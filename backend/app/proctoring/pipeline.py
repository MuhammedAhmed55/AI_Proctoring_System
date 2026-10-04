"""
The per-session pipeline.

Owns the ordering — decode, preprocess, face, head pose, objects, violation
engine, evidence, persistence — and nothing else. Each stage is a module that
knows nothing about the others; this is the only place that knows they exist in
sequence.

    frame bytes
        |
        +-- decode once, scale twice (face 640px, objects 960px)
        |
        +-- FaceDetector      -> raw yaw / pitch / roll for this frame
        |     |
        |     +-- HeadPoseAnalyzer -> calibrated, smoothed, hysteretic state
        |
        +-- ObjectDetector    -> normalised labels and confidences
        |
        +-- ViolationEngine   -> temporal confirmation, one event per incident
        |
        +-- EvidenceCapturer  -> one image at confirmation, uploaded
        |
        +-- database          -> event row on close, then its evidence rows

One instance per exam attempt. The face landmarker and the head-pose analyzer
are stateful and must not be shared; YOLO is stateless and is.
"""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field

from app.core.config import settings
from app.core.logging import get_logger
from app.database import supabase_client
from app.proctoring import opencv_processor
from app.proctoring.evidence import EvidenceCapturer
from app.proctoring.face_detector import FaceDetector, FaceObservation
from app.proctoring.head_pose import CalibrationState, HeadPoseAnalyzer, HeadPoseState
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
    # Calibration state, so the client can show progress and only start the
    # exam once a baseline exists.
    calibration: str = CalibrationState.PENDING.value
    calibration_samples: int = 0
    # Debug-only. Absent in normal operation so nothing about the detector's
    # sensitivity reaches a student who might tune their behaviour to it.
    debug: dict | None = None

    def to_dict(self) -> dict:
        payload = {
            "face_detected": self.face_detected,
            "looking_away": self.looking_away,
            "direction": self.direction,
            "person_count": self.person_count,
            "objects": self.objects,
            "face_available": self.face_available,
            "objects_available": self.objects_available,
            "frame_index": self.frame_index,
            "calibration": self.calibration,
            "calibration_samples": self.calibration_samples,
        }
        if self.debug is not None:
            payload["debug"] = self.debug
        return payload


class ProctoringPipeline:
    """Processes frames for one attempt and persists the events they produce."""

    def __init__(self, attempt_id: str, settings_row: dict | None) -> None:
        self.attempt_id = attempt_id
        self._face = FaceDetector()
        self._pose = HeadPoseAnalyzer()
        self._objects = ObjectDetector.shared()
        self._evidence = EvidenceCapturer(attempt_id)
        self._engine = ViolationEngine(
            thresholds=Thresholds.from_settings_row(settings_row),
            detectors=EnabledDetectors.from_settings_row(settings_row),
        )
        self._frame_index = 0
        # YOLO runs every Nth frame; the last result is carried forward so the
        # violation engine sees a continuous signal rather than one that
        # flickers off on the frames object detection skipped.
        #
        # available=False until the first real inference. The default
        # ObjectObservation() is person_count=0 AND available=True, which is a
        # confident assertion that nobody is in frame - and it was what every
        # client saw for the first frames of every exam, and for the whole of
        # any session where object detection never ran. "Not measured yet" and
        # "measured, found nobody" must not look the same.
        self._last_objects = ObjectObservation(available=False)
        # True while the client has asked us to measure the neutral pose.
        # Frames during calibration feed the baseline and produce no events.
        self._calibrating = False
        # Calibration is only accepted near the start of the session. A client
        # able to re-baseline at will could declare any head position neutral
        # and walk out of the frame without a single event.
        self._calibration_deadline = time.monotonic() + settings.CALIBRATION_WINDOW_SECONDS
        self._closed = False

    # -- calibration ---------------------------------------------------
    def begin_calibration(self) -> bool:
        """
        Start measuring the student's neutral head position.

        Until this completes, "looking away" is measured against zero, which is
        wrong for every camera that is not exactly at eye level. The engine is
        told nothing during calibration, so a student settling into their chair
        cannot accrue events for it.

        Returns False when the window has passed. Refusing is the whole point:
        a client that could re-calibrate at any moment could redefine "facing
        the screen" to mean whatever it was doing at the time.
        """
        if time.monotonic() > self._calibration_deadline:
            logger.warning(
                "attempt %s: calibration refused, window has closed", self.attempt_id
            )
            return False
        self._calibrating = True
        self._pose.calibration.reset()
        logger.info("attempt %s: calibration started", self.attempt_id)
        return True

    def end_calibration(self) -> CalibrationState:
        self._calibrating = False
        state = self._pose.calibration.state
        logger.info(
            "attempt %s: calibration finished as %s (neutral yaw=%.1f pitch=%.1f)",
            self.attempt_id,
            state.value,
            self._pose.calibration.neutral_yaw,
            self._pose.calibration.neutral_pitch,
        )
        return state

    @property
    def calibration_state(self) -> CalibrationState:
        return self._pose.calibration.state

    def _should_run_objects(self) -> bool:
        """
        Whether object detection runs on this frame.

        Frame 1 always runs. The old test was `index % interval == 0`, which
        with any interval above 1 skipped the FIRST frame - so every session
        began by reporting the placeholder observation rather than a measured
        one.
        """
        interval = max(1, settings.YOLO_FRAME_INTERVAL)
        return interval == 1 or (self._frame_index - 1) % interval == 0

    # -- the frame loop ------------------------------------------------
    async def process_frame(self, payload: bytes) -> tuple[FrameResult, list[dict]]:
        """
        Run one frame through the pipeline.

        Returns the observation for the client and any events that opened or
        closed on this frame. Only closed events are persisted, because only
        they have a real duration. Raises FrameDecodeError for malformed input;
        every other failure is contained so one bad frame cannot end an exam.
        """
        self._frame_index += 1
        bundle = opencv_processor.decode_bundle(payload)

        # Inference is CPU-bound and would otherwise block the event loop,
        # stalling every other exam sharing this worker.
        face: FaceObservation = await asyncio.to_thread(self._face.analyse, bundle.face)

        # --- calibration path: measure, never judge ---------------------
        #
        # "Never judge" means no EVENTS. It does not mean no observation: the
        # person count was hardcoded to 0 here, so for the whole of calibration
        # - and for the entire session if calibration never reached READY - the
        # student's own screen read "0 person in frame" while they sat in front
        # of the camera. That is the reported bug, and it is a display of a
        # constant rather than a detection failure.
        #
        # Object detection is cheap enough to run here too, so the count is
        # real from the first frame. The violation engine is still not called,
        # so settling into your chair still cannot produce an event.
        # Calibration measures a HEAD-POSE baseline. That is the only thing it
        # is for, and so the only thing it may suppress.
        #
        # This used to return here, before the violation engine was ever
        # called. The effect was that nothing could be detected while
        # calibrating: a phone held up to the lens, a second person in the
        # room, an empty chair — no event, no evidence frame, nothing in the
        # report. And because a calibration that never reached READY was never
        # ended, "while calibrating" could mean the entire exam. A student
        # whose pose simply never solved was unmonitored from start to finish,
        # with the panel reading "Setting up" the whole way through.
        #
        # None of those detections depend on the baseline. Only looking-away
        # does, and that is the one signal held back below.
        calibrating = self._calibrating
        if calibrating:
            self._pose.calibrate(face.yaw_degrees, face.pitch_degrees)
            # Bounded in wall-clock time, not just in frames. Calibration.add()
            # skips unsolvable frames without counting them, so a face the
            # solver cannot read produces no progress and no failure — the
            # deadline is what stops that running forever. Past it we proceed
            # without a baseline, which degrades looking-away to being measured
            # from zero rather than disabling every other detector.
            if time.monotonic() > self._calibration_deadline:
                logger.warning(
                    "attempt %s: calibration window expired after %.0fs; "
                    "continuing without a baseline",
                    self.attempt_id,
                    settings.CALIBRATION_WINDOW_SECONDS,
                )
                self.end_calibration()
                calibrating = False

        if not face.face_detected:
            # Losing the face invalidates the smoothing window: the angles
            # after it is refound are a new run, not a continuation.
            self._pose.reset_tracking()
        pose: HeadPoseState = self._pose.update(face.yaw_degrees, face.pitch_degrees)

        if self._should_run_objects():
            self._last_objects = await asyncio.to_thread(self._objects.detect, bundle.objects)
        objects = self._last_objects

        phone = objects.highest("cell_phone")
        book = objects.highest("book")

        opened, closed = self._engine.observe(
            face_detected=face.face_detected,
            # The one signal that genuinely needs the baseline. Everything else
            # below is judged from the first frame.
            looking_away=False if calibrating else pose.looking_away,
            face_available=face.available,
            person_count=objects.person_count,
            objects_available=objects.available,
            phone_confidence=phone.confidence if phone else None,
            phone_bbox=phone.bbox if phone else None,
            book_confidence=book.confidence if book else None,
            book_bbox=book.bbox if book else None,
        )

        # --- evidence ---------------------------------------------------
        # At confirmation, and periodically after, for events still running.
        # The frame used is the original, not a working copy, so a teacher sees
        # what the camera actually sent.
        boxes = [
            {"label": o.label, "confidence": round(o.confidence, 3), "bbox": o.bbox}
            for o in objects.objects
        ]
        for event in list(opened) + self._engine.active_events():
            if self._evidence.should_capture(event):
                await asyncio.to_thread(
                    self._evidence.capture,
                    event,
                    bundle.original,
                    boxes,
                )

        for event in opened:
            # An opened event is worth telling the student about immediately —
            # the point of a visible warning is to correct behaviour — but it
            # is not written until it closes and its duration is known.
            logger.info(
                "attempt %s: %s opened (confidence=%s, frames=%d, pose=%s)",
                self.attempt_id,
                event.kind.value,
                event.confidence,
                event.frames,
                f"yaw={pose.yaw} pitch={pose.pitch}",
            )
            if event.kind.value == "LOOKING_AWAY":
                # The angles that produced it, so a disputed detection can be
                # examined rather than argued about.
                event.metadata.update(
                    {
                        "yaw": pose.yaw,
                        "pitch": pose.pitch,
                        "neutral_yaw": pose.neutral_yaw,
                        "neutral_pitch": pose.neutral_pitch,
                        "direction": pose.direction,
                        "calibrated": pose.calibration is CalibrationState.READY,
                    }
                )

        persisted = [await self._persist(event) for event in closed]

        result = FrameResult(
            face_detected=face.face_detected,
            looking_away=False if calibrating else pose.looking_away,
            direction="calibrating" if calibrating else pose.direction,
            person_count=objects.person_count,
            objects=[
                {"label": o.label, "confidence": round(o.confidence, 3), "bbox": o.bbox}
                for o in objects.objects
                if o.label != "person"
            ],
            face_available=face.available,
            objects_available=objects.available,
            frame_index=self._frame_index,
            calibration=pose.calibration.value,
            calibration_samples=self._pose.calibration.sample_count,
            debug=self._debug_payload(face, pose, objects),
        )

        return result, [p for p in persisted if p] + [
            self._describe(event, persisted=False) for event in opened
        ]

    def _debug_payload(
        self,
        face: FaceObservation,
        pose: HeadPoseState | None,
        objects: ObjectObservation | None,
    ) -> dict | None:
        """
        The numbers behind a decision. None unless PROCTORING_DEBUG is on.

        This is what makes a missed phone or a spurious looking-away
        diagnosable on real hardware instead of guessed at — it shows the raw
        angles, the neutral they are measured against, and every class the
        model saw including the ones filtered out.
        """
        if not settings.PROCTORING_DEBUG:
            return None
        payload: dict = {
            "raw_yaw": face.yaw_degrees,
            "raw_pitch": face.pitch_degrees,
            "raw_roll": face.roll_degrees,
        }
        if pose is not None:
            payload.update(
                {
                    "yaw": pose.yaw,
                    "pitch": pose.pitch,
                    "neutral_yaw": pose.neutral_yaw,
                    "neutral_pitch": pose.neutral_pitch,
                    "calibration": pose.calibration.value,
                }
            )
        if objects is not None:
            payload["detections"] = sorted(
                objects.debug_detections, key=lambda d: -d[1]
            )[:12]
        return payload

    async def _persist(self, event: ViolationEvent) -> dict | None:
        """
        Write one completed event, then the evidence that belongs to it.

        The order matters: proctoring_events must exist before an evidence row
        can reference it. A database failure is logged, not raised — losing an
        event must not end the exam.
        """
        row = await asyncio.to_thread(
            supabase_client.record_event,
            self.attempt_id,
            event.kind.value,
            confidence=event.confidence,
            duration_seconds=round(event.duration, 2),
            severity=event.severity.value,
            metadata={**event.metadata, "frames": event.frames},
        )

        event_id = (row or {}).get("id") if isinstance(row, dict) else None
        if event_id and event.evidence:
            await asyncio.to_thread(self._evidence.persist, str(event_id), event)
        elif event.evidence and not event_id:
            # The images exist but have nothing to hang off. Remove them rather
            # than leaving files nothing can ever reach or account for.
            logger.warning(
                "event row missing for attempt %s; discarding %d evidence images",
                self.attempt_id,
                len(event.evidence),
            )
            await asyncio.to_thread(
                supabase_client.delete_evidence_objects,
                [ref.storage_path for ref in event.evidence],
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
            "phase": event.phase.value,
            "evidence_count": len(event.evidence),
            "timestamp": time.time(),
        }

    async def finalise(self) -> list[dict]:
        """
        Close and persist anything still open.

        Called when the socket drops or the exam ends, so a student who submits
        while their phone is still in frame does not leave an event the teacher
        never sees — nor an evidence image with nothing pointing at it.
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
            "evidence_capture": settings.EVIDENCE_CAPTURE_ENABLED,
        }
