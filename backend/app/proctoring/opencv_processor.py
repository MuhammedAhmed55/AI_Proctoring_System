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
    """Bytes in, face-analysis frame out. Kept for callers that need only one."""
    return preprocess(decode_frame(payload))


@dataclass(frozen=True)
class FrameBundle:
    """
    One decoded frame at the resolutions the pipeline needs.

    Face analysis and object detection want different things. MediaPipe locates
    a face that fills much of the frame perfectly well at 640px and runs on
    every frame, so paying for more there is wasted. A hand-held phone is a few
    dozen pixels across and needs every one of them, so shrinking the frame
    before YOLO is what made it undetectable.

    Decoding once and scaling twice costs one resize; decoding twice would cost
    a full JPEG decode per frame.
    """

    face: ProcessedFrame
    objects: ProcessedFrame
    # The frame exactly as it arrived, for evidence. A teacher reviewing a
    # detection should see what the camera sent, not a downscaled working copy.
    original: np.ndarray


def decode_bundle(payload: bytes) -> FrameBundle:
    """The pipeline's entry point: bytes in, every view of the frame out."""
    raw = decode_frame(payload)
    objects = preprocess(raw, settings.OBJECT_FRAME_MAX_WIDTH)
    # Derived from the object frame rather than the original: it is already
    # decoded and never larger, so this is the cheaper of the two resizes.
    face = (
        objects
        if objects.width <= settings.FRAME_MAX_WIDTH
        else preprocess(objects.bgr, settings.FRAME_MAX_WIDTH)
    )
    return FrameBundle(face=face, objects=objects, original=raw)


@dataclass(frozen=True)
class EncodedImage:
    """
    Encoded bytes AND the dimensions they actually have.

    The dimensions are returned rather than left to the caller because this
    function may downscale: a caller reading them off the frame it passed in
    would record the size before the resize, and a teacher would be told an
    800px evidence image was 1920px wide.
    """

    data: bytes
    width: int
    height: int

    def __len__(self) -> int:
        return len(self.data)


def encode_jpeg(
    frame: np.ndarray,
    *,
    quality: int | None = None,
    max_width: int | None = None,
) -> EncodedImage | None:
    """
    Encode a frame as JPEG for storage. Returns None rather than raising.

    Used for evidence, where a failure must not disturb the exam: a violation
    without a picture is still a recorded violation, and losing the picture is
    better than losing the frame that follows it.
    """
    quality = settings.EVIDENCE_IMAGE_QUALITY if quality is None else quality
    max_width = settings.EVIDENCE_IMAGE_MAX_WIDTH if max_width is None else max_width

    try:
        height, width = frame.shape[:2]
        if width > max_width:
            scale = max_width / width
            frame = cv2.resize(
                frame,
                (max_width, max(1, int(round(height * scale)))),
                interpolation=cv2.INTER_AREA,
            )
            height, width = frame.shape[:2]
        ok, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, int(quality)])
        if not ok:
            return None
        return EncodedImage(data=buffer.tobytes(), width=int(width), height=int(height))
    except Exception:
        logger.exception("evidence frame could not be encoded")
        return None


def annotate(frame: np.ndarray, boxes: list[dict]) -> np.ndarray:
    """
    Draw detection boxes onto a copy of the frame.

    For the debug view and, when EVIDENCE_ANNOTATE is on, for stored evidence.
    Off by default there on purpose: a teacher judging a detection should see
    the unaltered frame, not the model's conclusion painted over it.

    `boxes` are dicts of {label, confidence, bbox} in this frame's coordinates.
    """
    try:
        canvas = frame.copy()
        for box in boxes:
            bbox = box.get("bbox") or []
            if len(bbox) != 4:
                continue
            x1, y1, x2, y2 = (int(v) for v in bbox)
            colour = (0, 0, 220) if box.get("label") != "person" else (120, 120, 120)
            cv2.rectangle(canvas, (x1, y1), (x2, y2), colour, 2)
            caption = f"{box.get('label', '?')} {float(box.get('confidence', 0)):.2f}"
            cv2.putText(
                canvas,
                caption,
                (x1, max(14, y1 - 6)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                colour,
                1,
                cv2.LINE_AA,
            )
        return canvas
    except Exception:
        logger.debug("annotation failed", exc_info=True)
        return frame
