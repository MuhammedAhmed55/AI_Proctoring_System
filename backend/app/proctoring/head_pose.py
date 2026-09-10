"""
Turning head angles into a trustworthy "looking away" signal.

This module exists because the raw per-frame angle is not a usable signal on
its own, for three separate reasons — and the previous implementation had all
three:

  1. NO BASELINE. A laptop camera sits below eye level, so a student looking
     straight at the screen has a real pitch of -15 to -25 degrees. Compared
     against zero with a 25-degree limit, that student is "looking away" for
     the entire exam. Every camera, chair height and screen position shifts
     this, so there is no fixed threshold that works for everyone. The fix is
     to measure each student's own neutral at the start and compare against
     that.

  2. NOISE. Landmark positions jitter frame to frame. A single threshold
     turns that jitter into a state that flaps on and off several times a
     second. The fix is a median over recent frames plus hysteresis: it takes
     a larger angle to enter the condition than to leave it.

  3. NO NOTION OF DURATION. That belongs to the violation engine and is
     deliberately not done here. This module answers "is the head away from
     neutral right now"; the engine answers "has it been, for long enough to
     matter".

Nothing here talks to a model, the database or the network. It takes angles
and returns a state, which makes it exhaustively testable without a camera.
"""

from __future__ import annotations

import statistics
from collections import deque
from dataclasses import dataclass, field
from enum import Enum

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class CalibrationState(str, Enum):
    PENDING = "PENDING"
    COLLECTING = "COLLECTING"
    READY = "READY"
    # Enough frames were collected but the student moved too much for them to
    # mean anything. Reported honestly rather than quietly accepting a bad
    # baseline, which would be worse than none.
    FAILED = "FAILED"


@dataclass(frozen=True)
class HeadPoseState:
    """What the head is doing right now, after baseline and smoothing."""

    looking_away: bool
    direction: str = "forward"
    # Smoothed angles relative to the calibrated neutral. None before enough
    # frames have accumulated, or when the pose could not be solved.
    yaw: float | None = None
    pitch: float | None = None
    # The raw, uncorrected values, kept for debugging and for the event
    # metadata a teacher may need to understand a disputed detection.
    raw_yaw: float | None = None
    raw_pitch: float | None = None
    calibration: CalibrationState = CalibrationState.PENDING
    neutral_yaw: float = 0.0
    neutral_pitch: float = 0.0


@dataclass
class Calibration:
    """
    The student's neutral head position, measured at the start of the exam.

    Collected while they are asked to look at the screen normally. The sample
    is REJECTED if they moved too much during it, because a baseline taken
    from a moving head is worse than no baseline: it would licence whatever
    direction they happened to be facing.
    """

    state: CalibrationState = CalibrationState.PENDING
    neutral_yaw: float = 0.0
    neutral_pitch: float = 0.0
    samples_yaw: list[float] = field(default_factory=list)
    samples_pitch: list[float] = field(default_factory=list)

    @property
    def ready(self) -> bool:
        return self.state is CalibrationState.READY

    @property
    def sample_count(self) -> int:
        return len(self.samples_yaw)

    def add(self, yaw: float | None, pitch: float | None) -> CalibrationState:
        """
        Feed one frame in. Returns the state after it.

        Frames with no solvable pose are skipped rather than counted, so a
        student whose face is briefly untracked simply takes a moment longer.
        """
        if self.state is CalibrationState.READY:
            return self.state
        if yaw is None or pitch is None:
            return CalibrationState.COLLECTING if self.samples_yaw else CalibrationState.PENDING

        self.state = CalibrationState.COLLECTING
        self.samples_yaw.append(yaw)
        self.samples_pitch.append(pitch)

        if len(self.samples_yaw) < settings.CALIBRATION_MIN_FRAMES:
            return self.state
        if len(self.samples_yaw) > settings.CALIBRATION_MAX_FRAMES:
            # Keep only the most recent window, so a student who settles after
            # a slow start still calibrates instead of being penalised for it.
            self.samples_yaw = self.samples_yaw[-settings.CALIBRATION_MAX_FRAMES :]
            self.samples_pitch = self.samples_pitch[-settings.CALIBRATION_MAX_FRAMES :]

        return self._try_finish()

    def _try_finish(self) -> CalibrationState:
        yaw_spread = max(self.samples_yaw) - min(self.samples_yaw)
        pitch_spread = max(self.samples_pitch) - min(self.samples_pitch)

        if (
            yaw_spread > settings.CALIBRATION_MAX_SPREAD_DEGREES
            or pitch_spread > settings.CALIBRATION_MAX_SPREAD_DEGREES
        ):
            # Still moving. Stay collecting; the window above means the sample
            # keeps sliding forward until they hold still.
            return CalibrationState.COLLECTING

        # Median, not mean: one frame where the pose solver produced nonsense
        # should not shift the baseline it will be compared against all exam.
        neutral_yaw = statistics.median(self.samples_yaw)
        neutral_pitch = statistics.median(self.samples_pitch)

        cap = settings.CALIBRATION_MAX_OFFSET_DEGREES
        if abs(neutral_yaw) > cap or abs(neutral_pitch) > cap:
            # A neutral this extreme means the student was not looking at the
            # screen while we measured. Accepting it would let them sit turned
            # away for the whole exam without a single event.
            logger.warning(
                "calibration rejected: neutral yaw=%.1f pitch=%.1f exceeds +/-%.0f",
                neutral_yaw,
                neutral_pitch,
                cap,
            )
            self.state = CalibrationState.FAILED
            return self.state

        self.neutral_yaw = neutral_yaw
        self.neutral_pitch = neutral_pitch
        self.state = CalibrationState.READY
        logger.info(
            "calibrated: neutral yaw=%.1f pitch=%.1f from %d frames",
            neutral_yaw,
            neutral_pitch,
            len(self.samples_yaw),
        )
        return self.state

    def reset(self) -> None:
        self.state = CalibrationState.PENDING
        self.samples_yaw.clear()
        self.samples_pitch.clear()
        self.neutral_yaw = 0.0
        self.neutral_pitch = 0.0


class HeadPoseAnalyzer:
    """
    One per session. Holds the calibration and the smoothing window.

    Deliberately stateful and deliberately separate from the detector: the
    detector reports one frame's geometry, this decides what a sequence of them
    means.
    """

    def __init__(self, calibration: Calibration | None = None) -> None:
        self.calibration = calibration or Calibration()
        window = max(1, settings.HEAD_POSE_SMOOTHING_FRAMES)
        self._yaw: deque[float] = deque(maxlen=window)
        self._pitch: deque[float] = deque(maxlen=window)
        # Hysteresis needs to remember whether we are currently out.
        self._away = False

    def reset_tracking(self) -> None:
        """Clear the smoothing window — used when the face is lost and refound."""
        self._yaw.clear()
        self._pitch.clear()
        self._away = False

    def calibrate(self, yaw: float | None, pitch: float | None) -> CalibrationState:
        return self.calibration.add(yaw, pitch)

    def update(self, yaw: float | None, pitch: float | None) -> HeadPoseState:
        """
        Feed one frame's raw angles in; get the current state out.

        An unsolvable pose returns the previous away-state rather than
        defaulting to "forward" or "away" — both would be inventions. In
        practice it means a momentary solver failure neither starts nor ends a
        condition.
        """
        if yaw is None or pitch is None:
            return HeadPoseState(
                looking_away=self._away,
                direction="unknown",
                calibration=self.calibration.state,
                neutral_yaw=self.calibration.neutral_yaw,
                neutral_pitch=self.calibration.neutral_pitch,
            )

        self._yaw.append(yaw)
        self._pitch.append(pitch)

        # Median over the window. With fewer frames than the window it still
        # works, just with less rejection — better than refusing to report.
        smooth_yaw = statistics.median(self._yaw) - self.calibration.neutral_yaw
        smooth_pitch = statistics.median(self._pitch) - self.calibration.neutral_pitch

        # Hysteresis. Entering needs LIMIT; leaving needs to come back inside
        # the smaller RECOVER. The gap between them is what stops the state
        # oscillating on landmark noise.
        yaw_gate = (
            settings.HEAD_YAW_RECOVER_DEGREES if self._away else settings.HEAD_YAW_LIMIT_DEGREES
        )
        pitch_gate = (
            settings.HEAD_PITCH_RECOVER_DEGREES
            if self._away
            else settings.HEAD_PITCH_LIMIT_DEGREES
        )

        yaw_out = abs(smooth_yaw) > yaw_gate
        pitch_out = abs(smooth_pitch) > pitch_gate
        self._away = yaw_out or pitch_out

        if not self._away:
            direction = "forward"
        elif yaw_out and abs(smooth_yaw) >= abs(smooth_pitch):
            direction = "right" if smooth_yaw > 0 else "left"
        else:
            direction = "down" if smooth_pitch < 0 else "up"

        if settings.PROCTORING_DEBUG:
            logger.debug(
                "HEAD_POSE raw_yaw=%.1f raw_pitch=%.1f "
                "neutral_yaw=%.1f neutral_pitch=%.1f "
                "yaw=%.1f pitch=%.1f gate_yaw=%.1f gate_pitch=%.1f "
                "calibration=%s looking_away=%s",
                yaw,
                pitch,
                self.calibration.neutral_yaw,
                self.calibration.neutral_pitch,
                smooth_yaw,
                smooth_pitch,
                yaw_gate,
                pitch_gate,
                self.calibration.state.value,
                self._away,
            )

        return HeadPoseState(
            looking_away=self._away,
            direction=direction,
            yaw=round(smooth_yaw, 1),
            pitch=round(smooth_pitch, 1),
            raw_yaw=round(yaw, 1),
            raw_pitch=round(pitch, 1),
            calibration=self.calibration.state,
            neutral_yaw=round(self.calibration.neutral_yaw, 1),
            neutral_pitch=round(self.calibration.neutral_pitch, 1),
        )
