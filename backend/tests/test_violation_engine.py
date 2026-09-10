"""
Tests for the temporal logic.

This is the module worth testing hardest: it is what stands between a 5fps
detector and a database with 300 identical rows in it. Every test below drives
the engine with an explicit clock rather than sleeping, so the whole suite runs
in milliseconds and the thresholds are exercised exactly.
"""

from __future__ import annotations

import pytest

from app.proctoring.violation_engine import (
    EnabledDetectors,
    EventKind,
    Severity,
    Thresholds,
    ViolationEngine,
)

# Deliberately short so the arithmetic in each test is obvious.
THRESHOLDS = Thresholds(
    looking_away=2.0,
    face_absence=5.0,
    object_persistence=1.0,
    multiple_person=1.5,
    cooldown=8.0,
)


def observe(engine: ViolationEngine, now: float, **overrides):
    """A clean frame, with the interesting bits overridden per test."""
    payload = {
        "face_detected": True,
        "looking_away": False,
        "face_available": True,
        "person_count": 1,
        "objects_available": True,
        "phone_confidence": None,
        "phone_bbox": None,
        "book_confidence": None,
        "book_bbox": None,
    }
    payload.update(overrides)
    return engine.observe(now=now, **payload)


def engine() -> ViolationEngine:
    return ViolationEngine(thresholds=THRESHOLDS, detectors=EnabledDetectors())


# Object conditions tolerate this many consecutive missed frames before the
# event closes. Named here so the tests read as intent rather than arithmetic.
RECOVERY = THRESHOLDS.object_recovery_frames


def clear_object(engine: ViolationEngine, start: float, step: float = 0.2, frames: int = 0):
    """
    Drive enough object-free frames to take the condition past its recovery
    window, and return the (opened, closed) of the frame that finally closes it.
    """
    frames = frames or RECOVERY + 1
    result = ([], [])
    for i in range(frames):
        result = observe(engine, start + i * step)
    return result


class TestNoEventBeforeThreshold:
    def test_single_frame_does_not_create_an_event(self):
        """The whole point: one noisy frame must never reach the database."""
        e = engine()
        opened, closed = observe(e, 0.0, phone_confidence=0.95)
        assert opened == []
        assert closed == []

    def test_condition_shorter_than_threshold_produces_nothing(self):
        e = engine()
        # Phone visible for 0.8s, threshold is 1.0s.
        observe(e, 0.0, phone_confidence=0.9)
        observe(e, 0.4, phone_confidence=0.9)
        observe(e, 0.8, phone_confidence=0.9)
        opened, closed = observe(e, 1.2)  # gone
        assert opened == []
        assert closed == []

    def test_a_sparse_detection_does_not_reach_the_threshold(self):
        """
        Time alone is not enough. An object seen twice, far apart, spans the
        duration threshold without ever having been reliably present, so the
        confirmation-frame gate refuses it.

        This replaces an older rule that restarted the clock on any single
        missed frame. That rule was too strict in the other direction: a phone
        held steadily still drops out of individual frames, and resetting on
        each dropout is part of why a visible phone was never reported.
        """
        e = engine()
        opened, _ = observe(e, 0.0, phone_confidence=0.9)
        assert opened == []
        # Long gap, well past the recovery window, so the run is abandoned.
        clear_object(e, 0.2, frames=RECOVERY + 2)
        opened, _ = observe(e, 2.0, phone_confidence=0.9)
        assert opened == [], "two sightings minutes apart are not a persistent object"

    def test_a_brief_detection_dropout_does_not_restart_the_clock(self):
        """
        The recovery window, from the other side. A phone visible throughout
        but missed by one frame is still one continuously present phone.
        """
        e = engine()
        for t in (0.0, 0.4, 0.8):
            observe(e, t, phone_confidence=0.9)
        observe(e, 1.0)  # one missed frame - inside the recovery window
        opened, _ = observe(e, 1.2, phone_confidence=0.9)
        assert len(opened) == 1
        assert opened[0].kind is EventKind.PHONE_DETECTED


class TestOneEventPerOccurrence:
    def test_sustained_condition_opens_exactly_one_event(self):
        """Five seconds of phone at 5fps is one event, not twenty-five."""
        e = engine()
        opened_total = []
        for i in range(26):  # 0.0 .. 5.0 at 0.2s
            opened, _ = observe(e, i * 0.2, phone_confidence=0.9)
            opened_total.extend(opened)

        assert len(opened_total) == 1
        assert opened_total[0].kind is EventKind.PHONE_DETECTED
        assert opened_total[0].severity is Severity.HIGH

    def test_event_closes_with_its_real_duration(self):
        e = engine()
        for i in range(21):  # phone present 0.0 .. 4.0
            observe(e, i * 0.2, phone_confidence=0.9)
        opened, closed = clear_object(e, 4.2)

        assert opened == []
        assert len(closed) == 1
        # Measured from when the condition STARTED to when it was LAST SEEN,
        # so it reflects what actually happened. The recovery window we spent
        # waiting to be sure is deliberately not counted as part of it.
        assert closed[0].duration == pytest.approx(4.0, abs=0.01)

    def test_a_dropout_inside_the_window_does_not_split_the_event(self):
        """One phone, briefly missed, is one event - not two short ones."""
        e = engine()
        for i in range(11):  # 0.0 .. 2.0, opens along the way
            observe(e, i * 0.2, phone_confidence=0.9)
        observe(e, 2.2)  # missed
        observe(e, 2.4)  # missed
        opened, closed = observe(e, 2.6, phone_confidence=0.9)
        assert opened == [] and closed == []

        for i in range(5):
            observe(e, 2.8 + i * 0.2, phone_confidence=0.9)
        _, closed = clear_object(e, 3.8)
        assert len(closed) == 1
        assert closed[0].duration == pytest.approx(3.6, abs=0.01)

    def test_event_reports_peak_confidence_not_first(self):
        """The clearest sighting is the useful one for a teacher."""
        e = engine()
        observe(e, 0.0, phone_confidence=0.72)
        observe(e, 0.5, phone_confidence=0.97)
        observe(e, 1.0, phone_confidence=0.80)
        observe(e, 1.5, phone_confidence=0.80)
        _, closed = clear_object(e, 2.0)
        assert closed[0].confidence == pytest.approx(0.97)

    def test_event_counts_the_frames_that_saw_it(self):
        """
        "Seen in 12 frames" and "seen in 3" are very different for a teacher
        weighing a marginal detection, so the count is recorded.
        """
        e = engine()
        for i in range(11):
            observe(e, i * 0.2, phone_confidence=0.9)
        _, closed = clear_object(e, 2.2)
        assert closed[0].frames == 11


class TestCooldown:
    def test_reoccurrence_within_cooldown_is_suppressed(self):
        """
        A phone drifting in and out of detection is one incident. Without the
        cooldown it would be a row every couple of seconds.
        """
        e = engine()
        for i in range(11):
            observe(e, i * 0.2, phone_confidence=0.9)
        _, closed = clear_object(e, 2.2)
        assert len(closed) == 1

        # Reappears 3s later — inside the 8s cooldown.
        opened_total = []
        for i in range(11):
            opened, _ = observe(e, 5.2 + i * 0.2, phone_confidence=0.9)
            opened_total.extend(opened)
        assert opened_total == []

    def test_reoccurrence_after_cooldown_opens_a_new_event(self):
        e = engine()
        for i in range(11):
            observe(e, i * 0.2, phone_confidence=0.9)
        clear_object(e, 2.2)

        opened_total = []
        for i in range(11):
            opened, _ = observe(e, 14.0 + i * 0.2, phone_confidence=0.9)
            opened_total.extend(opened)
        assert len(opened_total) == 1


class TestFaceConditions:
    def test_brief_face_loss_is_ignored(self):
        """A detector blinking for 200ms is not a five-second absence."""
        e = engine()
        opened, _ = observe(e, 0.0, face_detected=False)
        assert opened == []
        opened, _ = observe(e, 0.2, face_detected=False)
        assert opened == []

    def test_sustained_face_absence_opens_an_event(self):
        e = engine()
        opened_total = []
        for i in range(30):  # 6s of absence, threshold 5s
            opened, _ = observe(e, i * 0.2, face_detected=False)
            opened_total.extend(opened)
        assert len(opened_total) == 1
        assert opened_total[0].kind is EventKind.FACE_ABSENT

    def test_looking_away_requires_a_visible_face(self):
        """
        Absence and looking-away are separate conditions. A missing face must
        not also count as looking away, or one event becomes two.
        """
        e = engine()
        opened_total = []
        for i in range(30):
            opened, _ = observe(e, i * 0.2, face_detected=False, looking_away=True)
            opened_total.extend(opened)
        kinds = {event.kind for event in opened_total}
        assert EventKind.LOOKING_AWAY not in kinds
        assert EventKind.FACE_ABSENT in kinds


class TestDetectorAvailability:
    def test_unavailable_face_detector_creates_no_absence_event(self):
        """
        The critical failure mode: a model that will not load must not look
        like a student who left the room.
        """
        e = engine()
        opened_total = []
        for i in range(50):
            opened, _ = observe(e, i * 0.2, face_detected=False, face_available=False)
            opened_total.extend(opened)
        assert opened_total == []

    def test_unavailable_object_detector_creates_no_events(self):
        e = engine()
        opened_total = []
        for i in range(50):
            opened, _ = observe(
                e, i * 0.2, objects_available=False, phone_confidence=0.99, person_count=5
            )
            opened_total.extend(opened)
        assert opened_total == []

    def test_unavailable_detector_does_not_close_an_open_event(self):
        """
        If a model dies mid-event, the event must stay open rather than being
        closed with a truncated duration and a false "all clear".
        """
        e = engine()
        for i in range(11):
            observe(e, i * 0.2, phone_confidence=0.9)
        _, closed = observe(e, 2.2, objects_available=False)
        assert closed == []


class TestDisabledDetectors:
    def test_disabled_detector_never_produces_events(self):
        """A test with phone detection off cannot accrue a phone event."""
        e = ViolationEngine(
            thresholds=THRESHOLDS,
            detectors=EnabledDetectors(phone=False, book=True, multiple_face=True),
        )
        opened_total = []
        for i in range(50):
            opened, _ = observe(e, i * 0.2, phone_confidence=0.99)
            opened_total.extend(opened)
        assert opened_total == []


class TestMultiplePersons:
    def test_one_person_is_never_an_event(self):
        e = engine()
        opened_total = []
        for i in range(50):
            opened, _ = observe(e, i * 0.2, person_count=1)
            opened_total.extend(opened)
        assert opened_total == []

    def test_sustained_second_person_opens_one_event(self):
        e = engine()
        opened_total = []
        for i in range(20):  # 4s, threshold 1.5s
            opened, _ = observe(e, i * 0.2, person_count=2)
            opened_total.extend(opened)
        assert len(opened_total) == 1
        assert opened_total[0].kind is EventKind.MULTIPLE_FACE_DETECTED
        assert opened_total[0].metadata["person_count"] == 2


class TestFinalise:
    def test_finalise_closes_an_event_still_open(self):
        """
        A student submitting with a phone still in frame must not leave an
        event the teacher never sees.
        """
        e = engine()
        for i in range(11):
            observe(e, i * 0.2, phone_confidence=0.9)
        closed = e.finalise(now=3.0)
        assert len(closed) == 1
        assert closed[0].kind is EventKind.PHONE_DETECTED
        assert closed[0].duration == pytest.approx(3.0, abs=0.01)

    def test_finalise_is_idempotent(self):
        e = engine()
        for i in range(11):
            observe(e, i * 0.2, phone_confidence=0.9)
        e.finalise(now=3.0)
        assert e.finalise(now=4.0) == []

    def test_finalise_with_nothing_open_returns_nothing(self):
        assert engine().finalise(now=1.0) == []


class TestThresholdsFromSettings:
    def test_per_test_settings_override_the_defaults(self):
        t = Thresholds.from_settings_row(
            {"looking_away_seconds": 9.5, "face_absence_seconds": 11.0}
        )
        assert t.looking_away == 9.5
        assert t.face_absence == 11.0

    def test_missing_row_falls_back_to_defaults(self):
        assert Thresholds.from_settings_row(None).looking_away > 0

    def test_detector_flags_are_read_from_the_row(self):
        d = EnabledDetectors.from_settings_row(
            {
                "camera_enabled": True,
                "phone_detection": False,
                "book_detection": True,
                "multiple_face_detection": False,
            }
        )
        assert d.camera is True
        assert d.phone is False
        assert d.book is True
        assert d.multiple_face is False
