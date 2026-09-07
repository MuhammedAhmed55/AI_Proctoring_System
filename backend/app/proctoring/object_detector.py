"""
Object and person detection, via YOLO (ultralytics).

Responsibility boundary: this reports what objects a single frame contains. It
does not decide that a phone in frame is a violation — a hand holding a phone
for one frame at 0.71 confidence is an observation, and only the violation
engine knows whether it persisted long enough to matter.

The model is loaded lazily and shared across sessions. Unlike Face Mesh, YOLO
inference is stateless, so one instance can serve every concurrent exam.
"""

from __future__ import annotations

import threading
from dataclasses import dataclass, field

from app.core.config import settings
from app.core.logging import get_logger
from app.proctoring.opencv_processor import ProcessedFrame

logger = get_logger(__name__)

try:  # pragma: no cover - import guard
    from ultralytics import YOLO

    _YOLO_IMPORT_ERROR: str | None = None
except Exception as exc:  # pragma: no cover - import guard
    YOLO = None  # type: ignore[assignment]
    _YOLO_IMPORT_ERROR = str(exc)


# COCO class names this system cares about, mapped to our own vocabulary.
# Everything else YOLO can see is ignored rather than reported — a teacher does
# not need to know there is a chair in the room.
_CLASS_MAP = {
    "person": "person",
    "cell phone": "cell_phone",
    "book": "book",
    "laptop": "laptop",
    "tv": "screen",
    "remote": "cell_phone",  # frequently how a held phone is classified
}


@dataclass(frozen=True)
class DetectedObject:
    label: str
    confidence: float
    # [x1, y1, x2, y2] in the coordinates of the processed frame.
    bbox: list[int]


@dataclass(frozen=True)
class ObjectObservation:
    """What one frame contained. Absence of a field is not evidence of absence."""

    person_count: int = 0
    objects: list[DetectedObject] = field(default_factory=list)
    # False when the model could not run. Distinct from "ran and found nothing",
    # which is what makes it safe for the violation engine to ignore.
    available: bool = True
    error: str | None = None

    def highest(self, label: str) -> DetectedObject | None:
        matches = [o for o in self.objects if o.label == label]
        return max(matches, key=lambda o: o.confidence) if matches else None


class ObjectDetector:
    """Thread-safe lazy wrapper around a single YOLO model."""

    _instance: "ObjectDetector | None" = None
    _instance_lock = threading.Lock()

    def __init__(self) -> None:
        self._model = None
        self._load_error: str | None = _YOLO_IMPORT_ERROR
        self._load_lock = threading.Lock()
        self._load_attempted = False

    @classmethod
    def shared(cls) -> "ObjectDetector":
        """One model for the whole process; loading it per session would thrash memory."""
        with cls._instance_lock:
            if cls._instance is None:
                cls._instance = cls()
            return cls._instance

    def _ensure_loaded(self) -> bool:
        if self._model is not None:
            return True
        if self._load_attempted:
            # Do not retry a failed load on every frame.
            return False

        with self._load_lock:
            if self._model is not None:
                return True
            if self._load_attempted:
                return False
            self._load_attempted = True

            if YOLO is None:
                logger.warning(
                    "ultralytics is not installed - object detection is disabled. "
                    "Install it with: pip install ultralytics"
                )
                return False

            try:
                # ultralytics downloads the weights on first use if the path is
                # a known model name and the file is absent.
                logger.info("loading YOLO model from %s", settings.YOLO_MODEL_PATH)
                self._model = YOLO(settings.YOLO_MODEL_PATH)
                logger.info("YOLO model ready")
                return True
            except Exception as exc:
                self._load_error = str(exc)
                logger.exception("YOLO model failed to load")
                return False

    @property
    def available(self) -> bool:
        return self._ensure_loaded()

    def detect(self, frame: ProcessedFrame) -> ObjectObservation:
        """Detect objects in one frame. Never raises."""
        if not self._ensure_loaded():
            return ObjectObservation(
                available=False, error=self._load_error or "ultralytics unavailable"
            )

        try:
            results = self._model.predict(  # type: ignore[union-attr]
                frame.bgr,
                conf=settings.YOLO_CONFIDENCE_THRESHOLD,
                verbose=False,
            )
        except Exception as exc:
            logger.exception("YOLO inference failed")
            return ObjectObservation(available=False, error=str(exc))

        objects: list[DetectedObject] = []
        person_count = 0

        for result in results:
            names = getattr(result, "names", {}) or {}
            boxes = getattr(result, "boxes", None)
            if boxes is None:
                continue

            for box in boxes:
                try:
                    class_index = int(box.cls[0])
                    confidence = float(box.conf[0])
                    raw_label = str(names.get(class_index, class_index))
                except Exception:
                    continue

                label = _CLASS_MAP.get(raw_label)
                if label is None:
                    continue

                # Per-class floors on top of the model-wide one: a phone is
                # small and easily confused, so it needs more certainty than a
                # person filling the frame.
                floor = {
                    "person": settings.PERSON_CONFIDENCE_THRESHOLD,
                    "cell_phone": settings.PHONE_CONFIDENCE_THRESHOLD,
                    "book": settings.BOOK_CONFIDENCE_THRESHOLD,
                }.get(label, settings.YOLO_CONFIDENCE_THRESHOLD)
                if confidence < floor:
                    continue

                try:
                    x1, y1, x2, y2 = (int(v) for v in box.xyxy[0][:4])
                except Exception:
                    x1 = y1 = x2 = y2 = 0

                if label == "person":
                    person_count += 1

                objects.append(
                    DetectedObject(label=label, confidence=confidence, bbox=[x1, y1, x2, y2])
                )

        return ObjectObservation(person_count=person_count, objects=objects)
