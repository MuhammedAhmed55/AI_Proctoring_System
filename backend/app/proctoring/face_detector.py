"""
Face presence and head orientation, via the MediaPipe Tasks FaceLandmarker.

Responsibility boundary: this reports what it sees in ONE frame — whether a
face is present and roughly where the head is pointing. It has no memory and
makes no judgements. Deciding that a run of "looking away" frames constitutes
an event belongs to the violation engine, which is the only thing that knows
how long the condition has persisted.

API NOTE: mediapipe 1.x removed the legacy `mp.solutions` API. This uses the
Tasks API, which needs a model file on disk — see MEDIAPIPE_FACE_MODEL_PATH and
the download step in AI_PROCTORING.md. Head pose comes from the facial
transformation matrix the landmarker returns, which is a real 3D solve rather
than a PnP fit against a generic head model.
"""

from __future__ import annotations

import os
import threading
from dataclasses import dataclass

import numpy as np

from app.core.config import settings
from app.core.logging import get_logger
from app.proctoring.opencv_processor import ProcessedFrame

logger = get_logger(__name__)

# Imported lazily so the API still starts when mediapipe is absent. The
# pipeline then reports the detector as unavailable rather than inventing
# results.
try:  # pragma: no cover - import guard
    import mediapipe as mp
    from mediapipe.tasks import python as mp_python
    from mediapipe.tasks.python import vision as mp_vision

    _IMPORT_ERROR: str | None = None
except Exception as exc:  # pragma: no cover - import guard
    mp = None  # type: ignore[assignment]
    mp_python = None  # type: ignore[assignment]
    mp_vision = None  # type: ignore[assignment]
    _IMPORT_ERROR = str(exc)


@dataclass(frozen=True)
class FaceObservation:
    """What a single frame showed. Every field is an observation, not a verdict."""

    face_detected: bool
    face_count: int
    # None when no face was found, or when the pose could not be solved.
    # Positive yaw = head turned to the viewer's right.
    yaw_degrees: float | None = None
    pitch_degrees: float | None = None
    # True when the head is outside the configured cone THIS FRAME.
    looking_away: bool = False
    direction: str = "unknown"
    # False when the detector could not run at all — which is different from
    # "ran and saw nobody", and must never be treated as an absent face.
    available: bool = True
    error: str | None = None


def _euler_from_matrix(matrix: np.ndarray) -> tuple[float | None, float | None]:
    """
    Yaw and pitch in degrees from the landmarker's 4x4 transformation matrix.

    Returns (None, None) at gimbal lock rather than guessing — an unknown
    orientation must not be reported as "looking away".
    """
    try:
        rotation = np.asarray(matrix, dtype=np.float64)[:3, :3]
        sy = float(np.sqrt(rotation[0, 0] ** 2 + rotation[1, 0] ** 2))
        if sy < 1e-6:
            return None, None

        pitch = float(np.degrees(np.arctan2(-rotation[2, 0], sy)))
        yaw = float(np.degrees(np.arctan2(rotation[1, 0], rotation[0, 0])))

        # Normalise into [-180, 180] so a slight turn reads as a small value
        # rather than ~350.
        yaw = (yaw + 180.0) % 360.0 - 180.0
        pitch = (pitch + 180.0) % 360.0 - 180.0
        return yaw, pitch
    except Exception:
        logger.debug("euler extraction failed", exc_info=True)
        return None, None


class FaceDetector:
    """
    Wraps one FaceLandmarker.

    One instance per session: VIDEO running mode is stateful (it tracks between
    frames and requires monotonically increasing timestamps), so sharing one
    across concurrent exams would let one student's frames disturb another's
    tracking.
    """

    _warned_missing_model = False
    _warn_lock = threading.Lock()

    def __init__(self) -> None:
        self._landmarker = None
        self._init_error: str | None = _IMPORT_ERROR
        # detect_for_video requires strictly increasing timestamps.
        self._timestamp_ms = 0

        if mp is None:
            self._warn_once(
                "mediapipe is not installed - face analysis is disabled. "
                "Install it with: pip install mediapipe"
            )
            return

        model_path = settings.MEDIAPIPE_FACE_MODEL_PATH
        if not os.path.exists(model_path):
            self._init_error = f"face landmarker model not found at {model_path}"
            self._warn_once(
                f"{self._init_error} - face analysis is disabled. "
                "Download it with the command in AI_PROCTORING.md."
            )
            return

        try:
            options = mp_vision.FaceLandmarkerOptions(
                base_options=mp_python.BaseOptions(model_asset_path=model_path),
                running_mode=mp_vision.RunningMode.VIDEO,
                # >1 so a second face is visible here too; the authoritative
                # person count still comes from YOLO.
                num_faces=2,
                # The whole reason for this model over the plain FaceDetector:
                # it yields a real 3D head transform.
                output_facial_transformation_matrixes=True,
                output_face_blendshapes=False,
            )
            self._landmarker = mp_vision.FaceLandmarker.create_from_options(options)
        except Exception as exc:  # pragma: no cover - depends on native libs
            self._init_error = str(exc)
            logger.exception("FaceLandmarker failed to initialise")

    @classmethod
    def _warn_once(cls, message: str) -> None:
        """One warning per process, not one per exam session."""
        with cls._warn_lock:
            if not cls._warned_missing_model:
                cls._warned_missing_model = True
                logger.warning(message)

    @property
    def available(self) -> bool:
        return self._landmarker is not None

    def analyse(self, frame: ProcessedFrame) -> FaceObservation:
        """Analyse one frame. Never raises — a bad frame is not worth a dropped exam."""
        if self._landmarker is None:
            return FaceObservation(
                face_detected=False,
                face_count=0,
                available=False,
                error=self._init_error or "mediapipe unavailable",
            )

        try:
            image = mp.Image(image_format=mp.ImageFormat.SRGB, data=frame.rgb)
            # Must strictly increase; the real wall clock is not needed, only
            # ordering, so a simple counter at the sampling interval is enough.
            self._timestamp_ms += max(1, int(1000 / max(1, settings.PROCTORING_FPS)))
            result = self._landmarker.detect_for_video(image, self._timestamp_ms)
        except Exception as exc:
            logger.exception("FaceLandmarker processing failed")
            return FaceObservation(
                face_detected=False, face_count=0, available=False, error=str(exc)
            )

        landmarks = getattr(result, "face_landmarks", None) or []
        if not landmarks:
            return FaceObservation(face_detected=False, face_count=0)

        yaw = pitch = None
        matrices = getattr(result, "facial_transformation_matrixes", None) or []
        if matrices:
            yaw, pitch = _euler_from_matrix(matrices[0])

        looking_away = False
        direction = "forward"
        if yaw is not None and pitch is not None:
            if abs(yaw) > settings.HEAD_YAW_LIMIT_DEGREES:
                looking_away = True
                direction = "right" if yaw > 0 else "left"
            elif abs(pitch) > settings.HEAD_PITCH_LIMIT_DEGREES:
                looking_away = True
                direction = "down" if pitch > 0 else "up"
        else:
            # Pose unknown: report the face as present and forward rather than
            # inventing a direction that could become a violation.
            direction = "unknown"

        return FaceObservation(
            face_detected=True,
            face_count=len(landmarks),
            yaw_degrees=yaw,
            pitch_degrees=pitch,
            looking_away=looking_away,
            direction=direction,
        )

    def close(self) -> None:
        if self._landmarker is not None:
            try:
                self._landmarker.close()
            except Exception:  # pragma: no cover
                logger.debug("FaceLandmarker close failed", exc_info=True)
            self._landmarker = None
