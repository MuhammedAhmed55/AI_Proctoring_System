"""
Evidence capture.

When a violation is CONFIRMED, one frame is kept. That word does the important
work: nothing is stored while a detection is still a candidate, and nothing is
stored for a frame that never became an event. A 5fps stream that saved every
frame would be a video recorder — roughly 18,000 images per student per hour —
and this system is deliberately not one.

The rules, all configurable:

    capture at confirmation      one image, the moment the event opens
    then at most every N seconds while it continues (EVIDENCE_CAPTURE_COOLDOWN)
    at most M images per event   (EVIDENCE_MAX_PER_EVENT)
    at most K images per attempt (EVIDENCE_MAX_PER_ATTEMPT)

WHY THE METADATA IS WRITTEN LATER
The image is uploaded the instant the event opens, because that is the only
moment the frame exists. The database row that describes it cannot be written
until the event CLOSES, because only then does the proctoring_events row it
must reference exist. So this module holds a reference — a storage path and a
few numbers, not image bytes — on the event until the pipeline persists it.
That is also why finalise() matters: an exam that ends mid-violation must still
write the rows for evidence already uploaded, or the images would be orphans.
"""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field

import numpy as np

from app.core.config import settings
from app.core.logging import get_logger
from app.database import supabase_client
from app.proctoring import opencv_processor
from app.proctoring.violation_engine import ViolationEvent

logger = get_logger(__name__)


@dataclass(frozen=True)
class EvidenceRef:
    """
    An uploaded image, waiting for the event row it belongs to.

    Deliberately small: a path and some numbers. Holding image bytes in memory
    for the length of a violation would scale with the number of concurrent
    exams in exactly the wrong way.
    """

    storage_path: str
    captured_at: float
    captured_at_iso: str
    width: int
    height: int
    byte_size: int
    confidence: float | None = None
    metadata: dict = field(default_factory=dict)

    def to_row(self) -> dict:
        return {
            "storage_path": self.storage_path,
            "captured_at": self.captured_at_iso,
            "width": self.width,
            "height": self.height,
            "byte_size": self.byte_size,
            "confidence": self.confidence,
            "metadata": self.metadata,
        }


class EvidenceCapturer:
    """
    One per attempt. Owns the budget and the naming.

    Never raises. A failed upload costs a picture, not an exam: the violation
    is still recorded, and the teacher sees the event with no image rather than
    the student losing frames while we retry.
    """

    def __init__(self, attempt_id: str) -> None:
        self.attempt_id = attempt_id
        self._captured_total = 0
        self._enabled = settings.EVIDENCE_CAPTURE_ENABLED
        self._warned_unavailable = False

    @property
    def captured_total(self) -> int:
        return self._captured_total

    def should_capture(self, event: ViolationEvent, now: float | None = None) -> bool:
        """
        Is this event due an image right now?

        Called on the frame an event opens and on every frame it stays open,
        so it must be cheap and must answer False the overwhelming majority of
        the time.
        """
        if not self._enabled:
            return False
        if self._captured_total >= settings.EVIDENCE_MAX_PER_ATTEMPT:
            return False
        if len(event.evidence) >= settings.EVIDENCE_MAX_PER_EVENT:
            return False

        if event.last_evidence_at is None:
            # The confirmation frame. Always worth keeping — this is the image
            # a teacher will actually look at.
            return True

        now = time.monotonic() if now is None else now
        return (now - event.last_evidence_at) >= settings.EVIDENCE_CAPTURE_COOLDOWN_SECONDS

    def capture(
        self,
        event: ViolationEvent,
        frame: np.ndarray,
        boxes: list[dict] | None = None,
        now: float | None = None,
    ) -> EvidenceRef | None:
        """
        Encode, upload, and attach a reference to the event.

        Synchronous and CPU/network bound — the pipeline runs it off the event
        loop. Returns None on any failure, having logged it.
        """
        now = time.monotonic() if now is None else now

        image = frame
        if settings.EVIDENCE_ANNOTATE and boxes:
            image = opencv_processor.annotate(frame, boxes)

        encoded = opencv_processor.encode_jpeg(image)
        if not encoded:
            return None

        # Path carries the attempt, which is what the storage policies key on,
        # and the kind, which makes the bucket browsable when something needs
        # investigating by hand.
        path = f"{self.attempt_id}/{event.kind.value}/{uuid.uuid4().hex}.jpg"

        try:
            uploaded = supabase_client.upload_evidence(path, encoded.data)
        except Exception:
            logger.exception("evidence upload raised for attempt %s", self.attempt_id)
            return None

        if not uploaded:
            if not self._warned_unavailable:
                # Once per attempt. A misconfigured bucket would otherwise log
                # on every violation of every exam.
                self._warned_unavailable = True
                logger.warning(
                    "evidence could not be stored for attempt %s - check that the "
                    "'%s' bucket exists and migration 026 has been applied",
                    self.attempt_id,
                    settings.EVIDENCE_BUCKET,
                )
            return None

        # From the ENCODED image, not the frame passed in: encode_jpeg may have
        # downscaled it, and the row must describe the file that exists.
        ref = EvidenceRef(
            storage_path=path,
            captured_at=now,
            captured_at_iso=_iso_now(),
            width=encoded.width,
            height=encoded.height,
            byte_size=len(encoded.data),
            confidence=event.confidence,
            metadata={
                "kind": event.kind.value,
                "severity": event.severity.value,
                "frames": event.frames,
                **({"boxes": boxes} if boxes else {}),
            },
        )

        event.evidence.append(ref)
        event.last_evidence_at = now
        self._captured_total += 1

        logger.info(
            "evidence captured for attempt %s: %s (%dx%d, %d bytes, %d for this event)",
            self.attempt_id,
            event.kind.value,
            encoded.width,
            encoded.height,
            len(encoded.data),
            len(event.evidence),
        )
        return ref

    def persist(self, event_id: str, event: ViolationEvent) -> int:
        """
        Write the rows for everything captured during one event.

        Called once the event has closed and its database row exists. Returns
        how many rows were written; a partial failure leaves the images in
        storage, which is recoverable, rather than losing the event.
        """
        if not event.evidence:
            return 0

        rows = [ref.to_row() for ref in event.evidence]
        try:
            written = supabase_client.record_evidence(self.attempt_id, event_id, rows)
        except Exception:
            logger.exception("evidence metadata write raised for event %s", event_id)
            return 0

        if written < len(rows):
            logger.warning(
                "only %d of %d evidence rows were written for event %s",
                written,
                len(rows),
                event_id,
            )
        return written


def _iso_now() -> str:
    """Wall-clock time for the row. The monotonic clock is for intervals only."""
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()
