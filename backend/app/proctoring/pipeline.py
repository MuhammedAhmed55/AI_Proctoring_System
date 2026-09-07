"""
The per-session pipeline.

Owns the ordering — decode, preprocess, face, objects, violation engine,
persistence — and nothing else. Each stage is a module that knows nothing about
the others; this is the only place that knows they exist in sequence.

One instance per exam attempt. Face Mesh is stateful and must not be shared;
YOLO is not and is not.
"""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field

from app.core.config import settings
from app.core.logging import get_logger
from app.database import supabase_client
from app.proctoring import opencv_processor
from app.proctoring.face_detector import FaceDetector, FaceObservation
from app.proctoring.object_detector import ObjectDetector, ObjectObservation
from app.proctoring.violation_engine import (
    EnabledDetectors,
    Thresholds,
    ViolationEngine,
    ViolationEvent,
)

logger = get_logger(__name__)


@dataclass
class FrameResult:
    """What the client is told about one frame."""

    face_detected: bool
    looking_away: bool
    direction: str
    person_count: int
    objects: list[dict] = field(default_factory=list)
    # Which detectors actually ran. The UI shows "unavailable" rather than
    # implying a clean frame when a model could not load.
    face_available: bool = True
    objects_available: bool = True
    frame_index: int = 0

    def to_dict(self) -> dict:
        return {
            "face_detected": self.face_detected,
            "looking_away": self.looking_away,
            "direction": self.direction,
            "person_count": self.person_count,
            "objects": self.objects,
            "face_available": self.face_available,
            "objects_available": self.objects_available,
            "frame_index": self.frame_index,
        }


class ProctoringPipeline:
    """Processes frames for one attempt and persists the events they produce."""

    def __init__(self, attempt_id: str, settings_row: dict | None) -> None:
        self.attempt_id = attempt_id
        self._face = FaceDetector()
        self._objects = ObjectDetector.shared()
        self._engine = ViolationEngine(
            thresholds=Thresholds.from_settings_row(settings_row),
            detectors=EnabledDetectors.from_settings_row(settings_row),
        )
        self._frame_index = 0
        # YOLO runs every Nth frame; the last result is carried forward so the
        # violation engine sees a continuous signal rather than one that
        # flickers off on the frames object detection skipped.
        self._last_objects = ObjectObservation()
        self._closed = False

    async def process_frame(self, payload: bytes) -> tuple[FrameResult, list[dict]]:
        """
        Run one frame through the pipeline.

        Returns the observation for the client and any events that CLOSED on
        this frame — only closed events are persisted, because only they have a
        real duration. Raises FrameDecodeError for malformed input; every other
        failure is contained so one bad frame cannot end an exam.
        """
        self._frame_index += 1
        frame = opencv_processor.decode_and_preprocess(payload)

        # Inference is CPU-bound and would otherwise block the event loop,
        # stalling every other exam sharing this worker.
        face: FaceObservation = await asyncio.to_thread(self._face.analyse, frame)

        run_objects = (self._frame_index % max(1, settings.YOLO_FRAME_INTERVAL)) == 0
        if run_objects:
            self._last_objects = await asyncio.to_thread(self._objects.detect, frame)
        objects = self._last_objects

        phone = objects.highest("cell_phone")
        book = objects.highest("book")

        opened, closed = self._engine.observe(
            face_detected=face.face_detected,
            looking_away=face.looking_away,
            face_available=face.available,
            person_count=objects.person_count,
            objects_available=objects.available,
            phone_confidence=phone.confidence if phone else None,
            phone_bbox=phone.bbox if phone else None,
            book_confidence=book.confidence if book else None,
            book_bbox=book.bbox if book else None,
        )

        # An opened event is worth telling the student about immediately — the
        # point of a visible warning is to correct behaviour — but it is not
        # written until it closes and its duration is known.
        for event in opened:
            logger.info(
                "attempt %s: %s opened (confidence=%s)",
                self.attempt_id,
                event.kind.value,
                event.confidence,
            )

        persisted = [await self._persist(event) for event in closed]

        result = FrameResult(
            face_detected=face.face_detected,
            looking_away=face.looking_away,
            direction=face.direction,
            person_count=objects.person_count,
            objects=[
                {"label": o.label, "confidence": round(o.confidence, 3), "bbox": o.bbox}
                for o in objects.objects
                if o.label != "person"
            ],
            face_available=face.available,
            objects_available=objects.available,
            frame_index=self._frame_index,
        )

        return result, [p for p in persisted if p] + [
            self._describe(event, persisted=False) for event in opened
        ]

    async def _persist(self, event: ViolationEvent) -> dict | None:
        """Write one completed event. A database failure is logged, not raised."""
        await asyncio.to_thread(
            supabase_client.record_event,
            self.attempt_id,
            event.kind.value,
            confidence=event.confidence,
            duration_seconds=round(event.duration, 2),
            severity=event.severity.value,
            metadata=event.metadata,
        )
        return self._describe(event, persisted=True)

    @staticmethod
    def _describe(event: ViolationEvent, *, persisted: bool) -> dict:
        return {
            "type": event.kind.value,
            "severity": event.severity.value,
            "confidence": round(event.confidence, 3) if event.confidence else None,
            "duration_seconds": round(event.duration, 2) if persisted else None,
            "state": "closed" if persisted else "opened",
            "timestamp": time.time(),
        }

    async def finalise(self) -> list[dict]:
        """
        Close and persist anything still open.

        Called when the socket drops or the exam ends, so a student who submits
        while their phone is still in frame does not leave an event the teacher
        never sees.
        """
        if self._closed:
            return []
        self._closed = True

        events = self._engine.finalise()
        persisted = [await self._persist(event) for event in events]
        self._face.close()
        return [p for p in persisted if p]

    @property
    def detector_status(self) -> dict:
        """Reported on connect so the UI can be honest about what is running."""
        return {
            "face_analysis": self._face.available,
            "object_detection": self._objects.available,
        }
