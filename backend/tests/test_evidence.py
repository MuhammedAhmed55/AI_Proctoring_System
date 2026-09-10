"""
Evidence capture: the budget, the naming, and the failure modes.

The behaviour worth pinning down is what this does NOT do. Capturing on every
frame would turn a proctoring system into a video recorder — roughly 18,000
images per student per hour at 5fps — so the tests below are mostly about
restraint: one image at confirmation, a cooldown after that, a cap per event
and a cap per attempt.

Storage is stubbed. These exercise the decisions this module makes, not
Supabase's upload API.
"""

from __future__ import annotations

import numpy as np
import pytest

from app.core.config import settings
from app.proctoring.evidence import EvidenceCapturer
from app.proctoring.violation_engine import EventKind, Severity, ViolationEvent


@pytest.fixture
def frame() -> np.ndarray:
    """A real array, so the JPEG encoding path actually runs."""
    image = np.full((480, 640, 3), 60, dtype=np.uint8)
    image[100:300, 150:400] = 200
    return image


@pytest.fixture
def uploads(monkeypatch) -> list[tuple[str, int]]:
    """Records every upload instead of performing one."""
    recorded: list[tuple[str, int]] = []

    def fake_upload(path: str, payload: bytes) -> bool:
        recorded.append((path, len(payload)))
        return True

    monkeypatch.setattr("app.database.supabase_client.upload_evidence", fake_upload)
    return recorded


def event(kind: EventKind = EventKind.PHONE_DETECTED) -> ViolationEvent:
    return ViolationEvent(
        kind=kind,
        severity=Severity.HIGH,
        started_at=0.0,
        confidence=0.42,
        frames=4,
    )


class TestCaptureBudget:
    def test_the_confirmation_frame_is_always_captured(self):
        capturer = EvidenceCapturer("attempt-1")
        assert capturer.should_capture(event(), now=0.0) is True

    def test_a_second_capture_waits_for_the_cooldown(self, frame, uploads):
        """
        Without this, an event lasting a minute at 5fps would store 300 images
        of the same phone.
        """
        capturer = EvidenceCapturer("attempt-1")
        e = event()
        capturer.capture(e, frame, now=0.0)

        assert capturer.should_capture(e, now=1.0) is False
        assert capturer.should_capture(e, now=5.0) is False
        assert (
            capturer.should_capture(
                e, now=settings.EVIDENCE_CAPTURE_COOLDOWN_SECONDS + 0.1
            )
            is True
        )

    def test_an_event_stops_at_its_cap(self, frame, uploads):
        capturer = EvidenceCapturer("attempt-1")
        e = event()
        for i in range(settings.EVIDENCE_MAX_PER_EVENT + 3):
            now = i * (settings.EVIDENCE_CAPTURE_COOLDOWN_SECONDS + 1)
            if capturer.should_capture(e, now=now):
                capturer.capture(e, frame, now=now)
        assert len(e.evidence) == settings.EVIDENCE_MAX_PER_EVENT

    def test_an_attempt_stops_at_its_cap(self, frame, uploads, monkeypatch):
        """A pathological session must not be able to fill the bucket."""
        monkeypatch.setattr(settings, "EVIDENCE_MAX_PER_ATTEMPT", 4)
        capturer = EvidenceCapturer("attempt-1")
        for i in range(10):
            e = event()
            if capturer.should_capture(e, now=float(i)):
                capturer.capture(e, frame, now=float(i))
        assert capturer.captured_total == 4

    def test_disabling_capture_stores_nothing(self, frame, uploads, monkeypatch):
        monkeypatch.setattr(settings, "EVIDENCE_CAPTURE_ENABLED", False)
        capturer = EvidenceCapturer("attempt-1")
        assert capturer.should_capture(event(), now=0.0) is False
        assert uploads == []


class TestCapture:
    def test_a_capture_uploads_a_real_jpeg(self, frame, uploads):
        capturer = EvidenceCapturer("attempt-1")
        ref = capturer.capture(event(), frame, now=0.0)
        assert ref is not None
        assert len(uploads) == 1
        path, size = uploads[0]
        assert size > 500, "an encoded frame, not an empty buffer"
        assert ref.byte_size == size

    def test_the_path_carries_the_attempt_and_the_kind(self, frame, uploads):
        """
        The storage policy in migration 026 parses the first path segment, so
        the attempt id leading is load-bearing, not cosmetic. The kind makes
        the bucket browsable when something needs checking by hand.
        """
        capturer = EvidenceCapturer("attempt-abc")
        ref = capturer.capture(event(EventKind.BOOK_DETECTED), frame, now=0.0)
        assert ref is not None
        assert ref.storage_path.startswith("attempt-abc/BOOK_DETECTED/")
        assert ref.storage_path.endswith(".jpg")

    def test_paths_are_unique(self, frame, uploads):
        """Two captures must never collide; the table has a unique index on it."""
        capturer = EvidenceCapturer("attempt-1")
        paths = set()
        for i in range(6):
            e = event()
            ref = capturer.capture(e, frame, now=float(i))
            assert ref is not None
            paths.add(ref.storage_path)
        assert len(paths) == 6

    def test_the_image_is_downscaled_for_storage(self, uploads):
        big = np.full((1080, 1920, 3), 90, dtype=np.uint8)
        capturer = EvidenceCapturer("attempt-1")
        ref = capturer.capture(event(), big, now=0.0)
        assert ref is not None
        assert ref.width == settings.EVIDENCE_IMAGE_MAX_WIDTH

    def test_the_reference_is_attached_to_the_event(self, frame, uploads):
        capturer = EvidenceCapturer("attempt-1")
        e = event()
        capturer.capture(e, frame, now=3.0)
        assert len(e.evidence) == 1
        assert e.last_evidence_at == 3.0

    def test_the_row_records_what_it_was_evidence_of(self, frame, uploads):
        capturer = EvidenceCapturer("attempt-1")
        ref = capturer.capture(event(), frame, now=0.0)
        assert ref is not None
        row = ref.to_row()
        assert row["metadata"]["kind"] == "PHONE_DETECTED"
        assert row["metadata"]["severity"] == "HIGH"
        assert row["confidence"] == pytest.approx(0.42)
        assert row["captured_at"].endswith("+00:00")


class TestFailuresDoNotBreakTheExam:
    def test_a_failed_upload_returns_none_and_attaches_nothing(
        self, frame, monkeypatch
    ):
        """
        A violation without a picture is still a recorded violation. Losing the
        image must never cost the event, or the frames that follow it.
        """
        monkeypatch.setattr(
            "app.database.supabase_client.upload_evidence", lambda p, b: False
        )
        capturer = EvidenceCapturer("attempt-1")
        e = event()
        assert capturer.capture(e, frame, now=0.0) is None
        assert e.evidence == []
        assert capturer.captured_total == 0

    def test_an_upload_that_raises_is_contained(self, frame, monkeypatch):
        def boom(path, payload):
            raise RuntimeError("storage is down")

        monkeypatch.setattr("app.database.supabase_client.upload_evidence", boom)
        capturer = EvidenceCapturer("attempt-1")
        assert capturer.capture(event(), frame, now=0.0) is None

    def test_an_unencodable_frame_is_survived(self, uploads):
        capturer = EvidenceCapturer("attempt-1")
        assert capturer.capture(event(), np.zeros((0, 0, 3), dtype=np.uint8)) is None

    def test_persist_writes_one_row_per_image(self, frame, uploads, monkeypatch):
        written: list[tuple[str, str, int]] = []

        def fake_record(attempt_id, event_id, rows):
            written.append((attempt_id, event_id, len(rows)))
            return len(rows)

        monkeypatch.setattr("app.database.supabase_client.record_evidence", fake_record)

        capturer = EvidenceCapturer("attempt-1")
        e = event()
        capturer.capture(e, frame, now=0.0)
        capturer.capture(e, frame, now=settings.EVIDENCE_CAPTURE_COOLDOWN_SECONDS + 1)

        assert capturer.persist("event-9", e) == 2
        assert written == [("attempt-1", "event-9", 2)]

    def test_persist_with_no_images_does_nothing(self):
        capturer = EvidenceCapturer("attempt-1")
        assert capturer.persist("event-9", event()) == 0

    def test_a_metadata_failure_is_contained(self, frame, uploads, monkeypatch):
        def boom(attempt_id, event_id, rows):
            raise RuntimeError("database is down")

        monkeypatch.setattr("app.database.supabase_client.record_evidence", boom)
        capturer = EvidenceCapturer("attempt-1")
        e = event()
        capturer.capture(e, frame, now=0.0)
        assert capturer.persist("event-9", e) == 0
