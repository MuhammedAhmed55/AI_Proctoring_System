"""
PDF -> Gemini -> MCQ draft questions.

Kept entirely separate from the proctoring report generator: they share only
the Gemini client. One is exam authoring, the other is invigilation, and
coupling them would mean a change to invigilation wording could break question
generation.

Output is DRAFT material for a teacher to review before publishing — nothing
here writes to the tests tables. The teacher's existing question editor is the
publication path.
"""

from __future__ import annotations

import json
import re

from app.ai import gemini_client
from app.ai.gemini_client import GeminiUnavailable
from app.core.logging import get_logger

logger = get_logger(__name__)

_SYSTEM_INSTRUCTION = """\
You write multiple-choice exam questions from supplied source material.

RULES:
1. Use ONLY the supplied text. Do not introduce outside facts.
2. Every question must be answerable from the text alone.
3. Exactly one option is correct; the rest must be plausible but clearly wrong
   to someone who understood the material.
4. Do not write trick questions or rely on wording ambiguity.
5. Return ONLY valid JSON matching the requested schema. No commentary.
"""

_SCHEMA_HINT = """\
Return JSON of this exact shape:

{
  "questions": [
    {
      "prompt": "...",
      "marks": 1,
      "options": [
        {"content": "...", "is_correct": true},
        {"content": "...", "is_correct": false}
      ]
    }
  ]
}
"""


def extract_text_from_pdf(data: bytes) -> str:
    """
    Pull the text layer out of a PDF.

    pypdf is an optional dependency: without it this raises rather than
    returning empty text, so a missing install is a clear error instead of a
    silent "no questions could be generated".
    """
    try:
        from pypdf import PdfReader
    except Exception as exc:  # pragma: no cover - optional dependency
        raise RuntimeError(
            "pypdf is required to read PDFs: pip install pypdf"
        ) from exc

    import io

    reader = PdfReader(io.BytesIO(data))
    parts = [(page.extract_text() or "") for page in reader.pages]
    text = "\n\n".join(part.strip() for part in parts if part.strip())

    if not text:
        # A scanned PDF has no text layer; OCR would be needed and is out of
        # scope. Say so rather than sending an empty prompt.
        raise ValueError(
            "No text could be extracted. This PDF may be scanned images, "
            "which requires OCR."
        )
    return text


def _parse(payload: str) -> list[dict]:
    """Parse the model's JSON, tolerating a markdown code fence around it."""
    cleaned = payload.strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL)
    if fence:
        cleaned = fence.group(1)

    data = json.loads(cleaned)
    questions = data.get("questions") if isinstance(data, dict) else None
    if not isinstance(questions, list):
        raise ValueError("response did not contain a questions array")
    return questions


def _validate(questions: list[dict]) -> list[dict]:
    """
    Drop anything malformed rather than passing it to a teacher.

    A generated question with two correct answers or one option is not worth
    the teacher's time to fix, and silently repairing it would hide that the
    model misbehaved.
    """
    valid: list[dict] = []

    for question in questions:
        if not isinstance(question, dict):
            continue
        prompt = str(question.get("prompt") or "").strip()
        options = question.get("options")
        if not prompt or not isinstance(options, list) or len(options) < 2:
            continue

        cleaned_options = []
        correct = 0
        for option in options:
            if not isinstance(option, dict):
                continue
            content = str(option.get("content") or "").strip()
            if not content:
                continue
            is_correct = bool(option.get("is_correct"))
            correct += int(is_correct)
            cleaned_options.append({"content": content, "is_correct": is_correct})

        if len(cleaned_options) < 2 or correct != 1:
            logger.debug("discarding generated question with %s correct options", correct)
            continue

        try:
            marks = max(1, min(20, int(question.get("marks") or 1)))
        except Exception:
            marks = 1

        valid.append({"prompt": prompt, "marks": marks, "options": cleaned_options})

    return valid


def generate_from_text(text: str, *, count: int = 10) -> list[dict]:
    """Generate draft questions. Raises GeminiUnavailable when not configured."""
    if not gemini_client.is_available():
        raise GeminiUnavailable("Gemini is not configured; set GEMINI_API_KEY")

    # Long documents are truncated rather than chunked for now; the teacher can
    # generate per-section. Silently sending 500 pages would be slow and costly.
    excerpt = text[:40_000]

    prompt = (
        f"Write {count} multiple-choice questions from this material.\n\n"
        f"{_SCHEMA_HINT}\n\nSOURCE MATERIAL:\n\n{excerpt}"
    )

    raw = gemini_client.generate_text(prompt, system_instruction=_SYSTEM_INSTRUCTION)
    return _validate(_parse(raw))


def generate_from_pdf(data: bytes, *, count: int = 10) -> list[dict]:
    return generate_from_text(extract_text_from_pdf(data), count=count)
