"""
Frame decoding, detection plumbing, risk scoring and report wording.

These exercise the real modules — real JPEG bytes through real OpenCV, and the
real MediaPipe landmarker when its model is present. Nothing is stubbed to make
a result appear: where a model is unavailable the test asserts that the
pipeline says so, which is the behaviour that matters.
"""

from __future__ import annotations

import os

import cv2
import numpy as np
import pytest

from app.core.config import settings
from app.proctoring import risk_engine
from app.proctoring.face_detector import FaceDetector
from app.proctoring.object_detector import ObjectDetector
from app.proctoring.opencv_processor import (
    FrameDecodeError,
    decode_and_preprocess,
    decode_frame,
    preprocess,
)


def jpeg_bytes(width: int = 1280, height: int = 720) -> bytes:
    """A real encoded JPEG, so decoding is genuinely tested."""
    frame = np.full((height, width, 3), 40, dtype=np.uint8)
    cv2.rectangle(frame, (100, 100), (400, 400), (200, 180, 160), -1)
    ok, buffer = cv2.imencode(".jpg", frame)
    assert ok
    return buffer.tobytes()


class TestFrameDecoding:
    def test_decodes_a_real_jpeg(self):
        frame = decode_frame(jpeg_bytes())
        assert frame.shape == (720, 1280, 3)

    def test_empty_payload_is_rejected(self):
        with pytest.raises(FrameDecodeError):
            decode_frame(b"")

    def test_non_image_bytes_are_rejected(self):
        """A malformed frame must be a handled condition, not a crash."""
        with pytest.raises(FrameDecodeError):
            decode_frame(b"this is not an image")

    def test_oversized_payload_is_rejected_before_decoding(self):
        """Guards memory against a client sending huge frames."""
        with pytest.raises(FrameDecodeError, match="exceeds"):
            decode_frame(b"\x00" * (settings.MAX_FRAME_BYTES + 1))


class TestPreprocessing:
    def test_downscales_to_the_configured_width(self):
        processed = preprocess(decode_frame(jpeg_bytes(1280, 720)))
        assert processed.width == settings.FRAME_MAX_WIDTH
        # Aspect ratio preserved.
        assert processed.height == pytest.approx(settings.FRAME_MAX_WIDTH * 720 / 1280, abs=1)

    def test_does_not_upscale_a_small_frame(self):
        """Upscaling costs inference time for detail that is not there."""
        processed = preprocess(decode_frame(jpeg_bytes(320, 240)))
        assert processed.width == 320

    def test_produces_both_colour_spaces(self):
        """MediaPipe wants RGB, YOLO wants BGR; converting once avoids doing it twice."""
        processed = decode_and_preprocess(jpeg_bytes())
        assert processed.bgr.shape == processed.rgb.shape
        # A red-dominant BGR pixel must be blue-dominant in RGB.
        assert not np.array_equal(processed.bgr, processed.rgb)

    def test_records_the_original_dimensions(self):
        processed = decode_and_preprocess(jpeg_bytes(1280, 720))
        assert processed.original_width == 1280
        assert processed.scale > 1.0


class TestFaceDetector:
    def test_reports_no_face_on_a_blank_frame(self):
        """
        A frame with nobody in it must report face_detected False while staying
        available — "ran and saw nobody" is not the same as "could not run".
        """
        detector = FaceDetector()
        if not detector.available:
            pytest.skip(f"face landmarker model not present at {settings.MEDIAPIPE_FACE_MODEL_PATH}")
        try:
            observation = detector.analyse(decode_and_preprocess(jpeg_bytes()))
            assert observation.available is True
            assert observation.face_detected is False
            assert observation.face_count == 0
            # No face means no orientation to report. The detector no longer
            # carries a looking_away verdict at all - that decision needs the
            # calibrated neutral and several frames of history, and lives in
            # HeadPoseAnalyzer. See test_head_pose.py for the guarantee that an
            # absent face never becomes a looking-away state.
            assert observation.yaw_degrees is None
            assert observation.pitch_degrees is None
            assert not hasattr(observation, "looking_away")
        finally:
            detector.close()

    def test_missing_model_reports_unavailable_not_absent(self, monkeypatch):
        """
        The failure mode that would silently fabricate violations: a detector
        that cannot load must NOT look like an empty room.
        """
        monkeypatch.setattr(settings, "MEDIAPIPE_FACE_MODEL_PATH", "does/not/exist.task")
        detector = FaceDetector()
        observation = detector.analyse(decode_and_preprocess(jpeg_bytes()))
        assert observation.available is False
        assert observation.error


class TestObjectDetector:
    def test_reports_availability_honestly(self):
        """
        Either the model loads and detection runs, or it reports unavailable.
        There is no third state where empty results are passed off as a clean
        frame.
        """
        detector = ObjectDetector.shared()
        observation = detector.detect(decode_and_preprocess(jpeg_bytes()))
        if detector.available:
            assert observation.available is True
            # A flat grey rectangle contains no people.
            assert observation.person_count == 0
        else:
            assert observation.available is False
            assert observation.error


class TestRiskEngine:
    def test_no_events_scores_zero(self):
        result = risk_engine.calculate([])
        assert result.score == 0
        assert result.band == "NONE"

    def test_a_high_weight_event_scores_more_than_a_low_weight_one(self):
        phone = risk_engine.calculate([{"kind": "PHONE_DETECTED"}])
        looking = risk_engine.calculate([{"kind": "LOOKING_AWAY"}])
        assert phone.score > looking.score

    def test_score_is_capped_at_100(self):
        """An uncapped score would imply a precision these inputs do not have."""
        events = [{"kind": "PHONE_DETECTED", "duration_seconds": 120}] * 50
        assert risk_engine.calculate(events).score == 100

    def test_longer_events_score_higher_but_not_proportionally(self):
        brief = risk_engine.calculate([{"kind": "PHONE_DETECTED", "duration_seconds": 1}])
        long = risk_engine.calculate([{"kind": "PHONE_DETECTED", "duration_seconds": 120}])
        assert long.score > brief.score
        # Capped multiplier: 120x the duration must not be 120x the score.
        assert long.score < brief.score * 3

    def test_low_confidence_contributes_less(self):
        certain = risk_engine.calculate([{"kind": "PHONE_DETECTED", "confidence": 0.99}])
        marginal = risk_engine.calculate([{"kind": "PHONE_DETECTED", "confidence": 0.71}])
        assert certain.score > marginal.score

    def test_unknown_event_kinds_are_ignored_not_guessed(self):
        assert risk_engine.calculate([{"kind": "SOMETHING_NEW"}]).score == 0

    def test_breakdown_explains_the_arithmetic(self):
        result = risk_engine.calculate(
            [{"kind": "PHONE_DETECTED"}, {"kind": "PHONE_DETECTED"}, {"kind": "LOOKING_AWAY"}]
        )
        kinds = {c["kind"]: c for c in result.contributions}
        assert kinds["PHONE_DETECTED"]["count"] == 2
        assert kinds["LOOKING_AWAY"]["count"] == 1
        assert result.total_events == 3

    def test_bands_follow_the_score(self):
        assert risk_engine.calculate([{"kind": "LOOKING_AWAY"}]).band == "LOW"
        assert risk_engine.calculate([{"kind": "PHONE_DETECTED"}] * 4).band == "HIGH"


class TestReportGenerator:
    """
    The wording rules are a correctness requirement, not a style preference: a
    report that reads as an accusation will be acted on as one.
    """

    @staticmethod
    def snapshot(events: list[dict]) -> dict:
        return {
            "attempt": {"status": "SUBMITTED", "started_at": "2026-09-07T10:00:00Z"},
            "student": {"name": "Test Student"},
            "test": {"title": "Database Midterm", "subject_code": "CS340", "duration_minutes": 60},
            "counters": {},
            "settings": {"camera_enabled": True},
            "events": events,
        }

    def test_clean_attempt_does_not_manufacture_concern(self):
        from app.ai import report_generator

        report = report_generator.generate(self.snapshot([]))
        assert report["risk_score"] == 0
        assert "no events" in report["summary"].lower()

    def test_fallback_is_marked_as_not_ai_generated(self, monkeypatch):
        """
        A deterministic summary and a model-written one must be
        distinguishable, or nobody can tell which they are reading.
        """
        from app.ai import gemini_client, report_generator

        monkeypatch.setattr(gemini_client, "is_available", lambda: False)
        report = report_generator.generate(self.snapshot([{"kind": "PHONE_DETECTED"}]))
        assert report["ai_generated"] is False
        assert report["model"] is None

    def test_report_never_asserts_cheating(self, monkeypatch):
        from app.ai import gemini_client, report_generator

        monkeypatch.setattr(gemini_client, "is_available", lambda: False)
        report = report_generator.generate(
            self.snapshot(
                [
                    {"kind": "PHONE_DETECTED", "confidence": 0.95, "duration_seconds": 8},
                    {"kind": "MULTIPLE_FACE_DETECTED", "duration_seconds": 20},
                ]
            )
        )
        body = report["body"].lower()
        for forbidden in ("cheated", "cheating", "guilty", "misconduct occurred", "dishonest"):
            assert forbidden not in body, f"report asserted {forbidden!r}"

    def test_report_attributes_detections_to_the_system(self, monkeypatch):
        from app.ai import gemini_client, report_generator

        monkeypatch.setattr(gemini_client, "is_available", lambda: False)
        report = report_generator.generate(self.snapshot([{"kind": "PHONE_DETECTED"}]))
        assert "automated proctoring system" in report["body"].lower()

    def test_report_defers_the_decision_to_the_teacher(self, monkeypatch):
        from app.ai import gemini_client, report_generator

        monkeypatch.setattr(gemini_client, "is_available", lambda: False)
        report = report_generator.generate(self.snapshot([{"kind": "PHONE_DETECTED"}]))
        assert "final decision is yours" in report["body"].lower()

    def test_payload_excludes_data_the_model_does_not_need(self):
        """Answers and marks are not required to describe invigilation."""
        from app.ai import report_generator

        risk = risk_engine.calculate([])
        payload = report_generator.build_payload(self.snapshot([]), risk)
        serialised = str(payload).lower()
        assert "score" not in payload["attempt"]
        assert "answers" not in serialised
