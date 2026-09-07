"""
Thin wrapper around the Gemini API.

Shared by the report generator and the MCQ generator, which are otherwise
entirely separate: one summarises proctoring events, the other turns a PDF into
questions, and mixing them would couple exam authoring to invigilation.

The key lives only here, server-side. Nothing in this module is reachable from
the browser.
"""

from __future__ import annotations

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

try:  # pragma: no cover - import guard
    from google import genai
    from google.genai import types as genai_types

    _IMPORT_ERROR: str | None = None
except Exception as exc:  # pragma: no cover - import guard
    genai = None  # type: ignore[assignment]
    genai_types = None  # type: ignore[assignment]
    _IMPORT_ERROR = str(exc)


class GeminiUnavailable(RuntimeError):
    """Raised when Gemini is not installed or not configured."""


_client = None


def get_client():
    """Lazily construct the client so an unconfigured deployment still boots."""
    global _client
    if genai is None:
        raise GeminiUnavailable(f"google-genai is not installed: {_IMPORT_ERROR}")
    if not settings.gemini_configured:
        raise GeminiUnavailable("GEMINI_API_KEY is not set")
    if _client is None:
        _client = genai.Client(api_key=settings.GEMINI_API_KEY)
    return _client


def generate_text(prompt: str, *, system_instruction: str | None = None) -> str:
    """
    One-shot generation. Raises GeminiUnavailable so callers can fall back to a
    deterministic path rather than surfacing an error to a teacher.
    """
    client = get_client()
    config = None
    if system_instruction and genai_types is not None:
        config = genai_types.GenerateContentConfig(
            system_instruction=system_instruction,
            # Low temperature: these are factual summaries, not creative
            # writing, and a report that varies run to run is not trustworthy.
            temperature=0.2,
        )

    response = client.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=prompt,
        config=config,
    )
    text = getattr(response, "text", None)
    if not text:
        raise GeminiUnavailable("Gemini returned an empty response")
    return text.strip()


def is_available() -> bool:
    return genai is not None and settings.gemini_configured
