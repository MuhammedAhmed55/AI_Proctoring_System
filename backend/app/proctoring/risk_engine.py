"""
Turns stored events into a review-priority score.

WHAT THIS NUMBER IS: an ordering hint, so a teacher with forty attempts to look
at knows which three to open first.

WHAT IT IS NOT: evidence, a probability of cheating, or a verdict. Every input
is an automated detection with a false-positive rate — a sibling walking behind
a student scores exactly the same as a second person leaning in to help. The
score is deliberately capped and coarse to discourage reading precision into
it, and the report generator is instructed to describe it in those terms.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

# Points per event. Weighted by how hard the signal is to explain innocently,
# not by how "bad" it is: a phone in frame is specific, whereas looking away is
# something people do while thinking.
_WEIGHTS: dict[str, float] = {
    "PHONE_DETECTED": settings.RISK_PHONE_WEIGHT,
    "MULTIPLE_FACE_DETECTED": settings.RISK_MULTIPLE_PERSON_WEIGHT,
    "FACE_ABSENT": settings.RISK_FACE_ABSENT_WEIGHT,
    "BOOK_DETECTED": settings.RISK_BOOK_WEIGHT,
    "LOOKING_AWAY": settings.RISK_LOOKING_AWAY_WEIGHT,
    "TAB_SWITCH": settings.RISK_TAB_SWITCH_WEIGHT,
    "FULLSCREEN_EXIT": settings.RISK_FULLSCREEN_EXIT_WEIGHT,
    "CAMERA_DISABLED": settings.RISK_CAMERA_DISABLED_WEIGHT,
}


@dataclass(frozen=True)
class RiskBreakdown:
    """The score plus how it was reached, so a teacher can see the arithmetic."""

    score: int
    band: str
    contributions: list[dict]
    total_events: int

    def to_dict(self) -> dict:
        return {
            "score": self.score,
            "band": self.band,
            "total_events": self.total_events,
            "contributions": self.contributions,
        }


def _band(score: int) -> str:
    if score >= 70:
        return "HIGH"
    if score >= 35:
        return "MEDIUM"
    if score > 0:
        return "LOW"
    return "NONE"


def calculate(events: list[dict]) -> RiskBreakdown:
    """
    Score a list of stored proctoring_events rows.

    Longer events count for more, but with a capped multiplier: a phone visible
    for two minutes is worse than one visible for two seconds, but not sixty
    times worse. Confidence scales the contribution so a marginal 0.71
    detection does not weigh the same as a certain 0.98 one.
    """
    grouped: dict[str, list[dict]] = {}
    for event in events:
        kind = str(event.get("kind") or "")
        if kind:
            grouped.setdefault(kind, []).append(event)

    total = 0.0
    contributions: list[dict] = []

    for kind, group in sorted(grouped.items()):
        weight = _WEIGHTS.get(kind)
        if weight is None:
            # An unweighted kind contributes nothing rather than a default
            # guess — better to under-score than to invent significance.
            logger.debug("no risk weight configured for %s; skipping", kind)
            continue

        subtotal = 0.0
        for event in group:
            duration = event.get("duration_seconds")
            confidence = event.get("confidence")

            # 1.0 at the threshold, rising to the cap for sustained events.
            multiplier = 1.0
            if isinstance(duration, (int, float)) and duration > 0:
                multiplier = min(
                    settings.RISK_DURATION_BONUS_CAP, 1.0 + (float(duration) / 30.0)
                )

            # Browser-reported events carry no confidence; they are certainties,
            # so they are not discounted.
            certainty = 1.0
            if isinstance(confidence, (int, float)):
                certainty = max(0.0, min(1.0, float(confidence)))

            subtotal += weight * multiplier * certainty

        total += subtotal
        contributions.append(
            {
                "kind": kind,
                "count": len(group),
                "weight": weight,
                "points": round(subtotal, 1),
            }
        )

    # Capped at 100: beyond a certain amount of evidence the exact number stops
    # meaning anything, and an uncapped score would imply a precision the
    # inputs do not have.
    score = int(min(100.0, round(total)))
    contributions.sort(key=lambda c: c["points"], reverse=True)

    return RiskBreakdown(
        score=score,
        band=_band(score),
        contributions=contributions,
        total_events=len(events),
    )
