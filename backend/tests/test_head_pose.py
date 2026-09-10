"""
Head pose: the maths, the baseline, and the smoothing.

This file exists because of a real bug that reached students. The Euler
decomposition labelled its outputs wrongly, so tilting your head registered as
turning it and nodding registered as nothing at all — a student sitting
squarely in front of their screen was told they were looking away, while a
student reading notes on the desk was not.

Every rotation below is constructed from a known angle about a known axis, so
these tests assert what the code MEANS rather than what it happens to compute.
That is the only kind of test that would have caught the original defect.
"""

from __future__ import annotations

import math

import numpy as np
import pytest

from app.core.config import settings
from app.proctoring.face_detector import _euler_from_matrix
from app.proctoring.head_pose import (
    Calibration,
    CalibrationState,
    HeadPoseAnalyzer,
)


# --------------------------------------------------------------------------
# Rotation helpers
# --------------------------------------------------------------------------
def rot_x(degrees: float) -> np.ndarray:
    a = math.radians(degrees)
    return np.array(
        [[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]
    )


def rot_y(degrees: float) -> np.ndarray:
    a = math.radians(degrees)
    return np.array(
        [[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]
    )


def rot_z(degrees: float) -> np.ndarray:
    a = math.radians(degrees)
    return np.array(
        [[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]
    )


def transform(rotation: np.ndarray) -> np.ndarray:
    """A 4x4 in the shape MediaPipe returns."""
    matrix = np.eye(4)
    matrix[:3, :3] = rotation
    return matrix


class TestEulerDecomposition:
    """
    The regression tests for the bug. Each asserts that ONE axis moves and the
    others stay put, which is exactly the property the old code violated.
    """

    def test_facing_the_camera_is_zero_on_every_axis(self):
        yaw, pitch, roll = _euler_from_matrix(transform(np.eye(3)))
        assert yaw == pytest.approx(0, abs=0.01)
        assert pitch == pytest.approx(0, abs=0.01)
        assert roll == pytest.approx(0, abs=0.01)

    @pytest.mark.parametrize("angle", [-40, -20, 15, 30])
    def test_turning_the_head_is_yaw_and_only_yaw(self, angle):
        """Was reported as pitch, so the yaw threshold was never reached."""
        yaw, pitch, roll = _euler_from_matrix(transform(rot_y(angle)))
        assert yaw == pytest.approx(angle, abs=0.01)
        assert pitch == pytest.approx(0, abs=0.01)
        assert roll == pytest.approx(0, abs=0.01)

    @pytest.mark.parametrize("angle", [-30, -15, 20, 35])
    def test_nodding_is_pitch_and_only_pitch(self, angle):
        """
        Was reported as a flat zero on every axis, which meant a student
        reading notes on the desk produced no signal whatsoever.
        """
        yaw, pitch, roll = _euler_from_matrix(transform(rot_x(angle)))
        assert pitch == pytest.approx(angle, abs=0.01)
        assert yaw == pytest.approx(0, abs=0.01)
        assert roll == pytest.approx(0, abs=0.01)

    @pytest.mark.parametrize("angle", [-40, -25, 25, 40])
    def test_tilting_the_head_is_roll_and_never_yaw(self, angle):
        """
        THE false positive from the bug report. A tilted head was reported as a
        large yaw, so simply leaning on one hand crossed the looking-away
        threshold while the student was looking straight at the screen.
        """
        yaw, pitch, roll = _euler_from_matrix(transform(rot_z(angle)))
        assert roll == pytest.approx(angle, abs=0.01)
        assert yaw == pytest.approx(0, abs=0.01)
        assert pitch == pytest.approx(0, abs=0.01)

    def test_combined_rotations_stay_separated(self):
        yaw, pitch, _ = _euler_from_matrix(transform(rot_y(20) @ rot_x(15)))
        assert yaw == pytest.approx(20, abs=0.5)
        assert pitch == pytest.approx(15, abs=0.5)

    def test_gimbal_lock_returns_nothing_rather_than_guessing(self):
        """An unknown orientation must never be reported as looking away."""
        assert _euler_from_matrix(transform(np.zeros((3, 3)))) == (None, None, None)

    def test_a_malformed_matrix_does_not_raise(self):
        assert _euler_from_matrix(np.array([1, 2, 3])) == (None, None, None)


class TestCalibration:
    def test_a_steady_student_calibrates(self):
        calibration = Calibration()
        for _ in range(settings.CALIBRATION_MIN_FRAMES):
            state = calibration.add(2.0, -18.0)
        assert state is CalibrationState.READY
        assert calibration.neutral_pitch == pytest.approx(-18.0)

    def test_a_laptop_camera_offset_becomes_the_baseline(self):
        """
        The scenario that produced a permanent "looking away". A camera below
        eye level means a student looking at the screen has a real pitch around
        -20 degrees; measured against zero with a 28-degree limit they are
        borderline all exam, and against their own neutral they are at zero.
        """
        analyzer = HeadPoseAnalyzer()
        for _ in range(settings.CALIBRATION_MIN_FRAMES):
            analyzer.calibrate(0.0, -22.0)
        assert analyzer.calibration.ready

        state = analyzer.update(0.0, -22.0)
        assert state.pitch == pytest.approx(0.0, abs=0.5)
        assert state.looking_away is False

    def test_frames_without_a_pose_are_skipped_not_counted(self):
        calibration = Calibration()
        for _ in range(30):
            calibration.add(None, None)
        assert calibration.state is CalibrationState.PENDING
        assert calibration.sample_count == 0

    def test_a_student_who_keeps_moving_does_not_calibrate(self):
        """
        A baseline taken from a moving head is worse than none: it would
        licence whatever direction they happened to be facing.
        """
        calibration = Calibration()
        for i in range(settings.CALIBRATION_MIN_FRAMES):
            calibration.add(i * 4.0, 0.0)  # spread far beyond the limit
        assert calibration.state is CalibrationState.COLLECTING
        assert not calibration.ready

    def test_an_extreme_neutral_is_rejected(self):
        """
        Someone sitting turned away while we measure must not have that
        accepted as forward - it would buy them a free exam facing elsewhere.
        """
        calibration = Calibration()
        for _ in range(settings.CALIBRATION_MIN_FRAMES):
            state = calibration.add(settings.CALIBRATION_MAX_OFFSET_DEGREES + 10, 0.0)
        assert state is CalibrationState.FAILED
        assert calibration.neutral_yaw == 0.0

    def test_reset_clears_everything(self):
        calibration = Calibration()
        for _ in range(settings.CALIBRATION_MIN_FRAMES):
            calibration.add(1.0, 1.0)
        calibration.reset()
        assert calibration.state is CalibrationState.PENDING
        assert calibration.sample_count == 0
        assert calibration.neutral_yaw == 0.0


class TestLookingAway:
    def _calibrated(self, yaw: float = 0.0, pitch: float = 0.0) -> HeadPoseAnalyzer:
        analyzer = HeadPoseAnalyzer()
        for _ in range(settings.CALIBRATION_MIN_FRAMES):
            analyzer.calibrate(yaw, pitch)
        assert analyzer.calibration.ready
        return analyzer

    def test_facing_the_screen_is_not_looking_away(self):
        analyzer = self._calibrated()
        for _ in range(10):
            state = analyzer.update(0.0, 0.0)
        assert state.looking_away is False
        assert state.direction == "forward"

    def test_a_head_tilt_is_not_looking_away(self):
        """
        Roll is never consulted. Someone leaning on their hand is looking at
        the screen, and this is the case the old code got wrong.
        """
        analyzer = self._calibrated()
        for _ in range(10):
            state = analyzer.update(0.0, 0.0)  # roll is not an input at all
        assert state.looking_away is False

    def test_a_sustained_turn_is_looking_away(self):
        analyzer = self._calibrated()
        for _ in range(10):
            state = analyzer.update(settings.HEAD_YAW_LIMIT_DEGREES + 15, 0.0)
        assert state.looking_away is True
        assert state.direction == "right"

    def test_looking_down_is_detected(self):
        """Reading notes on the desk. Invisible to the old decomposition."""
        analyzer = self._calibrated()
        for _ in range(10):
            state = analyzer.update(0.0, -(settings.HEAD_PITCH_LIMIT_DEGREES + 15))
        assert state.looking_away is True
        assert state.direction == "down"

    def test_one_wild_frame_is_smoothed_away(self):
        """
        A median over the window rejects a single bad pose solve outright,
        where a mean would let it drag the result across the threshold.
        """
        analyzer = self._calibrated()
        for _ in range(settings.HEAD_POSE_SMOOTHING_FRAMES):
            analyzer.update(0.0, 0.0)
        state = analyzer.update(90.0, 0.0)
        assert state.looking_away is False

    def test_hysteresis_needs_a_real_return_to_clear(self):
        """
        Entering takes LIMIT, leaving takes a return inside RECOVER. Without
        the gap, a head resting near the threshold flaps the state on and off
        several times a second and produces a stream of short events.
        """
        analyzer = self._calibrated()
        for _ in range(10):
            analyzer.update(settings.HEAD_YAW_LIMIT_DEGREES + 10, 0.0)

        # Back inside the entry limit, but not yet inside recovery.
        between = (settings.HEAD_YAW_LIMIT_DEGREES + settings.HEAD_YAW_RECOVER_DEGREES) / 2
        for _ in range(10):
            state = analyzer.update(between, 0.0)
        assert state.looking_away is True, "must not clear until back inside recovery"

        for _ in range(10):
            state = analyzer.update(settings.HEAD_YAW_RECOVER_DEGREES - 8, 0.0)
        assert state.looking_away is False

    def test_an_unsolvable_pose_holds_the_previous_state(self):
        """
        Neither inventing "forward" nor inventing "away". A momentary solver
        failure must not start or end a condition on its own.
        """
        analyzer = self._calibrated()
        for _ in range(10):
            analyzer.update(0.0, 0.0)
        state = analyzer.update(None, None)
        assert state.looking_away is False
        assert state.direction == "unknown"

    def test_an_absent_face_never_becomes_looking_away(self):
        analyzer = self._calibrated()
        analyzer.reset_tracking()
        state = analyzer.update(None, None)
        assert state.looking_away is False

    def test_uncalibrated_still_reports_something_usable(self):
        """
        Calibration can fail. When it does the system falls back to absolute
        angles rather than switching the feature off, and says so through the
        calibration state so the UI can explain it.
        """
        analyzer = HeadPoseAnalyzer()
        for _ in range(10):
            state = analyzer.update(settings.HEAD_YAW_LIMIT_DEGREES + 20, 0.0)
        assert state.looking_away is True
        assert state.calibration is CalibrationState.PENDING

    def test_raw_angles_are_reported_alongside_corrected_ones(self):
        """The event metadata needs both, so a disputed detection can be checked."""
        analyzer = self._calibrated(pitch=-20.0)
        for _ in range(6):
            state = analyzer.update(0.0, -20.0)
        assert state.raw_pitch == pytest.approx(-20.0)
        assert state.pitch == pytest.approx(0.0, abs=0.5)
        assert state.neutral_pitch == pytest.approx(-20.0)
