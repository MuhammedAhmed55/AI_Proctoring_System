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
    """
    What a single frame showed. Every field is a measurement, not a verdict.

    Note what is NOT here any more: `looking_away`. Deciding that requires the
    student's calibrated neutral and several frames of history, neither of
    which a single-frame detector has. That decision moved to
    head_pose.HeadPoseAnalyzer, and removing the field from here is what stops
    it being made in the wrong place again.
    """

    face_detected: bool
    face_count: int
    # Degrees, in the camera's frame, with no baseline applied.
    # Positive yaw  = head turned to the viewer's right.
    # Positive pitch = chin up.
    # Positive roll = head tilted towards the viewer's right shoulder.
    # None when no face was found, or the pose could not be solved.
    yaw_degrees: float | None = None
    pitch_degrees: float | None = None
    roll_degrees: float | None = None
    # False when the detector could not run at all — which is different from
    # "ran and saw nobody", and must never be treated as an absent face.
    available: bool = True
    error: str | None = None


def _euler_from_matrix(
    matrix: np.ndarray,
) -> tuple[float | None, float | None, float | None]:
    """
    Yaw, pitch and roll in degrees from the landmarker's 4x4 transform.

    BUG THIS FIXES. The previous implementation used the standard XYZ
    decomposition but labelled its outputs wrongly, which made the whole
    looking-away feature measure the wrong thing:

        atan2(-R[2,0], sy)   is rotation about Y  -> YAW, was called "pitch"
        atan2(R[1,0], R[0,0]) is rotation about Z -> ROLL, was called "yaw"
        atan2(R[2,1], R[2,2]) is rotation about X -> PITCH, was never computed

    The consequences were exactly what a student would report: tilting your
    head - which everyone does - produced a large "yaw" and tripped the
    looking-away threshold, while nodding down at the desk produced a "pitch"
    of zero and was never detected at all.

    Verified against synthetic rotations in tests/test_head_pose.py rather than
    reasoned about, because getting this wrong silently is precisely the
    failure mode being fixed.

    Returns (None, None, None) at gimbal lock rather than guessing: an unknown
    orientation must never be reported as looking away.
    """
    try:
        rotation = np.asarray(matrix, dtype=np.float64)[:3, :3]

        # cos(pitch), from the standard XYZ decomposition. Near zero means the
        # head is pointing almost straight up or down and yaw/roll are no
        # longer separable.
        sy = float(np.sqrt(rotation[2, 1] ** 2 + rotation[2, 2] ** 2))
        if sy < 1e-6:
            return None, None, None

        pitch = float(np.degrees(np.arctan2(rotation[2, 1], rotation[2, 2])))
        yaw = float(np.degrees(np.arcsin(np.clip(-rotation[2, 0], -1.0, 1.0))))
        roll = float(np.degrees(np.arctan2(rotation[1, 0], rotation[0, 0])))

        # MediaPipe's canonical face looks down -Z, so a head facing the camera
        # yields a pitch near +/-180 rather than 0. Fold that back so "facing
        # the camera" is near zero on every axis and the numbers are readable
        # in logs and event metadata.
        pitch = _wrap180(pitch - 180.0) if pitch > 90.0 else pitch
        pitch = _wrap180(pitch + 180.0) if pitch < -90.0 else pitch

        return _wrap180(yaw), _wrap180(pitch), _wrap180(roll)
    except Exception:
        logger.debug("euler extraction failed", exc_info=True)
        return None, None, None


def _wrap180(angle: float) -> float:
    """Fold into [-180, 180] so a small turn reads as a small number."""
    return (angle + 180.0) % 360.0 - 180.0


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

        yaw = pitch = roll = None
        matrices = getattr(result, "facial_transformation_matrixes", None) or []
        if matrices:
            yaw, pitch, roll = _euler_from_matrix(matrices[0])

        # No threshold is applied here, on purpose. Whether these angles mean
        # the student is looking away depends on their calibrated neutral and
        # on how long it has held, and this function knows neither.
        return FaceObservation(
            face_detected=True,
            face_count=len(landmarks),
            yaw_degrees=yaw,
            pitch_degrees=pitch,
            roll_degrees=roll,
        )

    def close(self) -> None:
        if self._landmarker is not None:
            try:
                self._landmarker.close()
            except Exception:  # pragma: no cover
                logger.debug("FaceLandmarker close failed", exc_info=True)
            self._landmarker = None
