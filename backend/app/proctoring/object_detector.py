"""
Object and person detection, via YOLO (ultralytics).

Responsibility boundary: this reports what objects a single frame contains. It
does not decide that a phone in frame is a violation — a hand holding a phone
for one frame at 0.31 confidence is an observation, and only the violation
engine knows whether it persisted long enough to matter.

WHY A CLEARLY VISIBLE PHONE WAS NEVER REPORTED
----------------------------------------------
Three independent gates, all set as if this were a large-object problem:

  1. `predict(conf=0.50)` discarded every box below 0.50 inside the model,
     BEFORE the per-class thresholds below were ever consulted.
  2. `PHONE_CONFIDENCE_THRESHOLD = 0.70` on top of that.
  3. `imgsz` was left at the ultralytics default of 640, so a frame captured
     at higher resolution was letterboxed straight back down.

Measured on this exact model, a phone-sized object (roughly 40x80 px in a
640-wide frame) scores around 0.18, and a partially occluded one around 0.25.
Nothing the model produced could reach 0.70, so phone detection was off in
practice while appearing to be on.

The fix is not simply a lower number. A low floor is only safe because a
detection here is not a violation: the violation engine requires the object to
persist for OBJECT_PERSISTENCE_THRESHOLD seconds AND appear in
OBJECT_CONFIRMATION_FRAMES separate frames before an event opens. Confidence
filters what is worth considering; time is what decides.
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


# COCO class names mapped to this application's vocabulary. Model-specific
# names live HERE and nowhere else — the rest of the system speaks only in
# these labels, so swapping the model means editing this dict and nothing more.
#
# Everything else the model can see is ignored rather than reported: a teacher
# does not need to know there is a chair in the room.
# EARBUDS / AIRPODS / HEADPHONES ARE NOT IN THIS DICT, AND CANNOT BE.
#
# The pretrained weights are COCO, which has 80 classes and not one of them is
# an earbud, earphone, headphone, headset or smartwatch - verified against
# yolo11n.names rather than assumed. No confidence threshold reaches a class
# the model was never trained to emit, so adding "earbuds" to
# PROHIBITED_OBJECTS would silently never fire.
#
# Two ways to actually get it, neither a config change:
#
#   1. An open-vocabulary detector (YOLO-World, YOLOE). These take text
#      prompts - "earbuds", "wireless earphone" - and need no training. Slower
#      than yolo11n and the right first experiment.
#   2. Fine-tune a small YOLO on an earbud dataset and add the class here.
#
# Whichever is chosen, this dict and PROHIBITED_OBJECTS are the only things
# that change; the pipeline, the violation engine and the UI already speak in
# these labels.
CLASS_MAP: dict[str, str] = {
    "person": "person",
    "cell phone": "cell_phone",
    "book": "book",
    "laptop": "laptop",
    "tv": "screen",
    "remote": "cell_phone",  # a phone held in the hand is often classed as this
    "mouse": "mouse",
}

# The application event each object maps to. Objects with no event here are
# reported to the UI but never become violations on their own.
OBJECT_EVENT_MAP: dict[str, str] = {
    "cell_phone": "PHONE_DETECTED",
    "book": "BOOK_DETECTED",
}


def _floor_for(label: str, raw_label: str | None = None) -> float:
    """
    The confidence a detection of this class must reach to be reported.

    `remote` is held to a higher bar than a true `cell phone`. The alias exists
    because a phone gripped in the hand is frequently classed as a remote, but
    the inverse is just as true: every small handheld rectangle — a notepad, a
    diary, a calculator, a TV remote — looks like one. A real "cell phone"
    class hit is the model naming the object; a "remote" hit is us guessing it
    meant a phone, and a guess that accuses a student should have to be a
    confident one.
    """
    if raw_label == "remote":
        return settings.REMOTE_AS_PHONE_CONFIDENCE_THRESHOLD
    return {
        "person": settings.PERSON_CONFIDENCE_THRESHOLD,
        "cell_phone": settings.PHONE_CONFIDENCE_THRESHOLD,
        "book": settings.BOOK_CONFIDENCE_THRESHOLD,
        "laptop": settings.LAPTOP_CONFIDENCE_THRESHOLD,
    }.get(label, settings.YOLO_CONFIDENCE_THRESHOLD)


def _iou(a: list[int], b: list[int]) -> float:
    """Intersection over union of two [x1, y1, x2, y2] boxes."""
    ix1, iy1 = max(a[0], b[0]), max(a[1], b[1])
    ix2, iy2 = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, ix2 - ix1) * max(0, iy2 - iy1)
    if inter == 0:
        return 0.0
    area_a = max(0, a[2] - a[0]) * max(0, a[3] - a[1])
    area_b = max(0, b[2] - b[0]) * max(0, b[3] - b[1])
    union = area_a + area_b - inter
    return inter / union if union else 0.0


def _suppress_overlapping_phones(objects: list["DetectedObject"]) -> list["DetectedObject"]:
    """
    Drop a phone that is really the same object as a higher-confidence book.

    The model boxes one physical object once per class it is willing to
    consider, and nothing downstream knows those boxes are the same thing. A
    notepad held up to the camera came back as BOTH `book` at 0.81 and a
    phone at 0.55, and both were reported — so a student holding a notebook was
    recorded as holding a phone, at HIGH severity, with an evidence frame that
    plainly shows a notebook.

    Where the boxes overlap, the stronger classification is the one to believe.
    Only phones are suppressed, and only by a strictly more confident
    non-phone: a genuine phone resting on a book is two distinct boxes with
    little overlap, and survives.
    """
    phones = [o for o in objects if o.label == "cell_phone"]
    if not phones:
        return objects

    others = [o for o in objects if o.label not in ("cell_phone", "person")]
    if not others:
        return objects

    suppressed: list[DetectedObject] = []
    for phone in phones:
        for other in others:
            if other.confidence <= phone.confidence:
                continue
            if _iou(phone.bbox, other.bbox) >= settings.PHONE_OVERLAP_SUPPRESSION_IOU:
                logger.info(
                    "suppressed phone %.2f as %s %.2f (iou=%.2f) - same object",
                    phone.confidence,
                    other.label,
                    other.confidence,
                    _iou(phone.bbox, other.bbox),
                )
                suppressed.append(phone)
                break

    if not suppressed:
        return objects
    return [o for o in objects if o not in suppressed]


@dataclass(frozen=True)
class DetectedObject:
    label: str
    confidence: float
    # [x1, y1, x2, y2] in the coordinates of the processed frame.
    bbox: list[int]

    @property
    def area(self) -> int:
        return max(0, self.bbox[2] - self.bbox[0]) * max(0, self.bbox[3] - self.bbox[1])


@dataclass(frozen=True)
class ObjectObservation:
    """What one frame contained. Absence of a field is not evidence of absence."""

    person_count: int = 0
    objects: list[DetectedObject] = field(default_factory=list)
    # False when the model could not run. Distinct from "ran and found
    # nothing", which is what makes it safe for the violation engine to ignore.
    available: bool = True
    error: str | None = None
    # Everything the model returned above the model-wide floor, including
    # classes and confidences that did not qualify for reporting. Populated
    # only under PROCTORING_DEBUG — this is how you find out whether a missed
    # phone was seen weakly or not seen at all.
    debug_detections: list[tuple[str, float]] = field(default_factory=list)

    def highest(self, label: str) -> DetectedObject | None:
        matches = [o for o in self.objects if o.label == label]
        return max(matches, key=lambda o: o.confidence) if matches else None

    @property
    def prohibited(self) -> list[DetectedObject]:
        """Objects this exam's policy forbids, strongest first."""
        allowed = set(settings.PROHIBITED_OBJECTS)
        return sorted(
            (o for o in self.objects if o.label in allowed),
            key=lambda o: o.confidence,
            reverse=True,
        )


class ObjectDetector:
    """Thread-safe lazy wrapper around a single YOLO model."""

    _instance: "ObjectDetector | None" = None
    _instance_lock = threading.Lock()

    def __init__(self) -> None:
        self._model = None
        self._load_error: str | None = _YOLO_IMPORT_ERROR
        self._load_lock = threading.Lock()
        self._load_attempted = False
        self._model_name: str | None = None

    @classmethod
    def shared(cls) -> "ObjectDetector":
        """
        One model for the whole process.

        YOLO inference is stateless, so a single instance serves every
        concurrent exam. Loading it per session would multiply memory by the
        number of students and add a multi-second stall to the start of each
        exam.
        """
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
                self._model_name = settings.YOLO_MODEL_PATH

                # Say plainly at load time which prohibited classes this model
                # can actually see. A policy naming a class the weights do not
                # contain would otherwise fail silently forever.
                names = set((getattr(self._model, "names", {}) or {}).values())
                mapped = {CLASS_MAP[n] for n in names if n in CLASS_MAP}
                missing = [o for o in settings.PROHIBITED_OBJECTS if o not in mapped]
                if missing:
                    logger.warning(
                        "prohibited objects %s are not classes this model can detect; "
                        "they will never be reported",
                        missing,
                    )
                logger.info(
                    "YOLO ready: detectable=%s imgsz=%d conf=%.2f",
                    sorted(mapped),
                    settings.YOLO_IMAGE_SIZE,
                    settings.YOLO_CONFIDENCE_THRESHOLD,
                )
                return True
            except Exception as exc:
                self._load_error = str(exc)
                logger.exception("YOLO model failed to load")
                return False

    @property
    def available(self) -> bool:
        return self._ensure_loaded()

    @property
    def model_name(self) -> str | None:
        return self._model_name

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
                iou=settings.YOLO_IOU_THRESHOLD,
                # Explicit, and matched to the frame width the pipeline sends.
                # Leaving this at the default silently undid the higher capture
                # resolution that small-object detection depends on.
                imgsz=settings.YOLO_IMAGE_SIZE,
                device=settings.YOLO_DEVICE,
                max_det=settings.YOLO_MAX_DETECTIONS,
                verbose=False,
            )
        except Exception as exc:
            logger.exception("YOLO inference failed")
            return ObjectObservation(available=False, error=str(exc))

        objects: list[DetectedObject] = []
        debug: list[tuple[str, float]] = []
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

                if settings.PROCTORING_DEBUG:
                    # Everything the model saw, including what will be
                    # discarded below. This is the record that answers "was the
                    # phone missed, or seen and filtered out?".
                    debug.append((raw_label, round(confidence, 3)))

                label = CLASS_MAP.get(raw_label)
                if label is None:
                    continue
                if confidence < _floor_for(label, raw_label):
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

        # One physical object must not be reported as two different things.
        objects = _suppress_overlapping_phones(objects)

        if settings.PROCTORING_DEBUG:
            logger.debug(
                "OBJECT_DETECTION frame=%dx%d imgsz=%d model_floor=%.2f "
                "raw=%s reported=%s persons=%d",
                frame.width,
                frame.height,
                settings.YOLO_IMAGE_SIZE,
                settings.YOLO_CONFIDENCE_THRESHOLD,
                sorted(debug, key=lambda d: -d[1])[:12],
                [(o.label, round(o.confidence, 3)) for o in objects],
                person_count,
            )

        return ObjectObservation(
            person_count=person_count, objects=objects, debug_detections=debug
        )
