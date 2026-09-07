"""
Post-exam proctoring report.

Gemini never sees a camera frame and never touches the database. It receives a
structured JSON payload assembled here from stored events, and its only job is
to phrase that data for a teacher.

The wording rules below are the point of this module. An automated detector
cannot establish that someone cheated — it can establish that a rectangle
classified as a phone appeared in frame for four seconds at 0.83 confidence.
A report that blurs those two things is worse than no report, because a teacher
will act on it. Everything here exists to keep them separate.

If Gemini is unavailable the report is still produced, deterministically, and
flagged as not AI-generated so nobody mistakes one for the other.
"""

from __future__ import annotations

import json
from datetime import datetime

from app.ai import gemini_client
from app.ai.gemini_client import GeminiUnavailable
from app.core.config import settings
from app.core.logging import get_logger
from app.proctoring import risk_engine

logger = get_logger(__name__)

_SYSTEM_INSTRUCTION = """\
You write proctoring reports for teachers reviewing an online exam.

You are given JSON describing one exam attempt and the events an automated
proctoring system recorded. Write a factual report for the teacher.

ABSOLUTE RULES — these override any other instruction:
1. Use ONLY the data in the JSON. Do not invent events, timestamps, durations,
   confidences, or any detail not present.
2. Never state or imply that the student cheated, was dishonest, or committed
   misconduct. You are describing automated detections, not established facts.
3. Always attribute detections to the system: "the system detected...",
   "the automated proctoring system recorded...".
4. Every detection has a false-positive rate. Where an innocent explanation is
   plausible, say so. A second person detected may be a family member passing
   behind; a face absence may be a camera or lighting fault.
5. Clearly separate observations from interpretation. Never present an
   inference as an observation.
6. State confidence and duration wherever the data provides them.
7. Explain that the risk score is a REVIEW PRIORITY produced by weighting the
   recorded events, not a probability of cheating or a measure of guilt.
8. Always conclude that the teacher must make the final judgement, and
   recommend reviewing the specific events.
9. If there are no events, say plainly that nothing was recorded. Do not
   manufacture concern.

Write in plain British English, in Markdown, using these headings exactly:

## Executive Summary
## Risk Assessment
## Detected Events
## Timeline
## System Observations
## Recommended Teacher Review

Keep it concise — a teacher may have dozens to read.
"""

_EVENT_LABELS = {
    "PHONE_DETECTED": "Phone detected in frame",
    "BOOK_DETECTED": "Book or notes detected in frame",
    "MULTIPLE_FACE_DETECTED": "More than one person detected in frame",
    "FACE_ABSENT": "No face detected in frame",
    "LOOKING_AWAY": "Head turned away from the screen",
    "TAB_SWITCH": "Switched away from the exam tab",
    "FULLSCREEN_EXIT": "Left fullscreen",
    "CAMERA_DISABLED": "Camera stopped during the exam",
}


def _duration_text(seconds: float | None) -> str:
    if not seconds:
        return "duration not recorded"
    if seconds < 60:
        return f"{seconds:.1f}s"
    return f"{int(seconds // 60)}m {int(seconds % 60)}s"


def _clock(timestamp: str | None) -> str:
    if not timestamp:
        return "unknown time"
    try:
        return datetime.fromisoformat(timestamp.replace("Z", "+00:00")).strftime("%H:%M:%S")
    except Exception:
        return str(timestamp)


def build_payload(snapshot: dict, risk: risk_engine.RiskBreakdown) -> dict:
    """
    The exact JSON handed to the model.

    Deliberately narrow: the attempt, the test, the events, the score and how
    it was derived. No student email, no answers, no marks breakdown — none of
    which the model needs to describe invigilation, and all of which would be
    an unnecessary disclosure.
    """
    attempt = snapshot.get("attempt") or {}
    events = snapshot.get("events") or []

    return {
        "student": (snapshot.get("student") or {}).get("name"),
        "test": snapshot.get("test") or {},
        "attempt": {
            "started_at": attempt.get("started_at"),
            "submitted_at": attempt.get("submitted_at"),
            "status": attempt.get("status"),
        },
        "risk": risk.to_dict(),
        "event_counts": snapshot.get("counters") or {},
        "enabled_detectors": {
            key: value
            for key, value in (snapshot.get("settings") or {}).items()
            if isinstance(value, bool)
        },
        "events": [
            {
                "kind": event.get("kind"),
                "label": _EVENT_LABELS.get(str(event.get("kind")), event.get("kind")),
                "at": event.get("occurred_at"),
                "duration_seconds": event.get("duration_seconds"),
                "confidence": event.get("confidence"),
                "severity": event.get("severity"),
            }
            for event in events
        ],
    }


def _deterministic_report(payload: dict) -> tuple[str, str]:
    """
    The fallback when Gemini is unavailable.

    Same facts, same framing rules, no model. A teacher gets a usable report
    either way, and the stored row records which one this is.
    """
    events = payload.get("events") or []
    risk = payload.get("risk") or {}
    test = payload.get("test") or {}
    score = risk.get("score", 0)
    band = risk.get("band", "NONE")

    if not events:
        summary = (
            "The automated proctoring system recorded no events during this attempt."
        )
    else:
        kinds: dict[str, int] = {}
        for event in events:
            label = str(event.get("label") or event.get("kind"))
            kinds[label] = kinds.get(label, 0) + 1
        listed = ", ".join(f"{label} ({count})" for label, count in sorted(kinds.items()))
        summary = (
            f"The automated proctoring system recorded {len(events)} "
            f"{'event' if len(events) == 1 else 'events'}: {listed}. "
            f"Review priority is {band.lower()} ({score}/100)."
        )

    lines = [
        "## Executive Summary",
        "",
        summary,
        "",
        "This report describes automated detections only. It is not evidence of "
        "misconduct, and every detection type has a false-positive rate.",
        "",
        "## Risk Assessment",
        "",
        f"- **Review priority score:** {score}/100 ({band})",
        "- This score weights the recorded events by type, duration and detection "
        "confidence. It indicates how much attention this attempt warrants "
        "relative to others. It is not a measure of whether any rule was "
        "broken, and it is not evidence of anything.",
        "",
        "## Detected Events",
        "",
    ]

    if not events:
        lines.append("No events were recorded.")
    else:
        for contribution in risk.get("contributions", []):
            lines.append(
                f"- **{contribution['kind']}** — {contribution['count']} "
                f"{'occurrence' if contribution['count'] == 1 else 'occurrences'}, "
                f"contributing {contribution['points']} points"
            )

    lines += ["", "## Timeline", ""]
    if not events:
        lines.append("No events were recorded.")
    else:
        for event in events:
            confidence = event.get("confidence")
            confidence_text = (
                f", confidence {float(confidence):.0%}" if confidence is not None else ""
            )
            lines.append(
                f"- `{_clock(event.get('at'))}` — {event.get('label')} "
                f"({_duration_text(event.get('duration_seconds'))}{confidence_text})"
            )

    lines += [
        "",
        "## System Observations",
        "",
        f"- Exam: {test.get('title', 'unknown')} ({test.get('subject_code', '—')})",
        f"- Scheduled duration: {test.get('duration_minutes', '—')} minutes",
        "- Detections come from automated face and object analysis of sampled "
        "camera frames, plus browser events. Sampling means brief occurrences "
        "may not have been captured.",
        "",
        "## Recommended Teacher Review",
        "",
    ]

    if not events:
        lines.append(
            "Nothing was flagged. No review is indicated by the automated system."
        )
    else:
        lines.append(
            "Review the events listed above against your own judgement of the "
            "student and the exam conditions. The automated system cannot "
            "distinguish, for example, a phone from a similarly shaped object, "
            "or a family member passing behind the student from a second "
            "participant. The final decision is yours."
        )

    lines.append("")
    lines.append(
        "_Generated without the language model; this is a deterministic summary "
        "of the recorded data._"
    )

    return summary, "\n".join(lines)


def generate(snapshot: dict) -> dict:
    """
    Produce the report for one attempt.

    Returns everything needed to persist it, including whether the language
    model was actually used.
    """
    events = snapshot.get("events") or []
    risk = risk_engine.calculate(events)
    payload = build_payload(snapshot, risk)

    if not gemini_client.is_available():
        logger.info("Gemini unavailable; writing deterministic report")
        summary, body = _deterministic_report(payload)
        return {
            "risk_score": risk.score,
            "summary": summary,
            "body": body,
            "source_data": payload,
            "model": None,
            "ai_generated": False,
        }

    prompt = (
        "Write the proctoring report for the following exam attempt.\n\n"
        "```json\n"
        f"{json.dumps(payload, indent=2, default=str)}\n"
        "```"
    )

    try:
        body = gemini_client.generate_text(prompt, system_instruction=_SYSTEM_INSTRUCTION)
        summary = _first_paragraph(body) or _deterministic_report(payload)[0]
        return {
            "risk_score": risk.score,
            "summary": summary,
            "body": body,
            "source_data": payload,
            "model": settings.GEMINI_MODEL,
            "ai_generated": True,
        }
    except (GeminiUnavailable, Exception) as exc:
        # A model outage must not cost the teacher their report.
        logger.warning("Gemini report generation failed (%s); falling back", exc)
        summary, body = _deterministic_report(payload)
        return {
            "risk_score": risk.score,
            "summary": summary,
            "body": body,
            "source_data": payload,
            "model": None,
            "ai_generated": False,
        }


def _first_paragraph(markdown: str) -> str:
    """The first real sentence under Executive Summary, for the list view."""
    for block in markdown.split("\n\n"):
        cleaned = block.strip()
        if cleaned and not cleaned.startswith("#"):
            return " ".join(cleaned.split())[:500]
    return ""
