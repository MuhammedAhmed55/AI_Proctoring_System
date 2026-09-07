"""
Frame decoding and preprocessing.

Responsibility boundary: this module turns bytes into a normalised image array
and nothing else. It knows nothing about faces, objects, violations or the
database — the detectors take what it produces and it takes nothing back.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class FrameDecodeError(ValueError):
    """The bytes were not a decodable image. Never raised past the socket handler."""


@dataclass(frozen=True)
class ProcessedFrame:
    """A frame ready for inference, plus what it took to get there."""

    # BGR, as OpenCV produces and YOLO expects.
    bgr: np.ndarray
    # RGB, as MediaPipe expects. Converted once here rather than in each detector.
    rgb: np.ndarray
    width: int
    height: int
    original_width: int
    original_height: int

    @property
    def scale(self) -> float:
        """Multiply a coordinate in this frame by this to get the original."""
        return self.original_width / self.width if self.width else 1.0


def decode_frame(payload: bytes) -> np.ndarray:
    """
    Decode JPEG/WebP/PNG bytes into a BGR array.

    Raises FrameDecodeError rather than returning None so a malformed frame is
    a handled condition at the call site instead of an AttributeError three
    frames later.
    """
    if not payload:
        raise FrameDecodeError("empty frame payload")
    if len(payload) > settings.MAX_FRAME_BYTES:
        # A client sending oversized frames is either misconfigured or hostile;
        # either way the pipeline should not spend memory decoding it.
        raise FrameDecodeError(
            f"frame of {len(payload)} bytes exceeds the {settings.MAX_FRAME_BYTES} byte limit"
        )

    buffer = np.frombuffer(payload, dtype=np.uint8)
    frame = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if frame is None:
        raise FrameDecodeError("bytes were not a decodable image")
    return frame


def preprocess(frame: np.ndarray, max_width: int | None = None) -> ProcessedFrame:
    """
    Downscale to the configured working width and produce both colour spaces.

    Only ever shrinks: upscaling a small frame adds inference cost for detail
    that is not there.
    """
    max_width = max_width or settings.FRAME_MAX_WIDTH
    original_height, original_width = frame.shape[:2]

    if original_width > max_width:
        scale = max_width / original_width
        # INTER_AREA is the right filter for shrinking; it averages rather than
        # sampling, so thin features survive instead of aliasing away.
        frame = cv2.resize(
            frame,
            (max_width, max(1, int(round(original_height * scale)))),
            interpolation=cv2.INTER_AREA,
        )

    height, width = frame.shape[:2]
    return ProcessedFrame(
        bgr=frame,
        rgb=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB),
        width=width,
        height=height,
        original_width=original_width,
        original_height=original_height,
    )


def decode_and_preprocess(payload: bytes) -> ProcessedFrame:
    """The pipeline's entry point: bytes in, inference-ready frame out."""
    return preprocess(decode_frame(payload))
