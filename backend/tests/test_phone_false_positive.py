"""
The notepad-reported-as-a-phone bug.

A student held a white notepad up to the camera. The model boxed that one
object twice — correctly as `book` at 0.81, and wrongly as a phone at 0.55 —
and both were reported, so the attempt recorded a PHONE_DETECTED event at HIGH
severity with an evidence frame that plainly showed a notepad.

Reported detections are accusations. These tests pin the two rules that stop
one object being reported as two different things.
"""

from app.core.config import settings
from app.proctoring.object_detector import (
    DetectedObject,
    _floor_for,
    _suppress_overlapping_phones,
)


def _phone(conf: float, bbox: list[int]) -> DetectedObject:
    return DetectedObject(label="cell_phone", confidence=conf, bbox=bbox)


def _book(conf: float, bbox: list[int]) -> DetectedObject:
    return DetectedObject(label="book", confidence=conf, bbox=bbox)


class TestOverlapSuppression:
    def test_the_reported_bug_a_notepad_is_not_also_a_phone(self):
        """The exact shape of the live frame: same object, book 0.81 vs phone 0.55."""
        box = [100, 120, 260, 340]
        kept = _suppress_overlapping_phones([_book(0.81, box), _phone(0.55, box)])

        assert [o.label for o in kept] == ["book"]

    def test_a_real_phone_lying_on_a_book_survives(self):
        """Two genuinely separate objects barely overlap, so neither is suppressed."""
        book = _book(0.80, [0, 0, 200, 200])
        phone = _phone(0.50, [210, 210, 260, 320])

        kept = _suppress_overlapping_phones([book, phone])

        assert {o.label for o in kept} == {"book", "cell_phone"}

    def test_a_confident_phone_beats_a_weaker_book_on_the_same_box(self):
        """Suppression only ever runs downhill — the stronger call wins."""
        box = [10, 10, 90, 170]
        kept = _suppress_overlapping_phones([_book(0.40, box), _phone(0.78, box)])

        assert {o.label for o in kept} == {"book", "cell_phone"}

    def test_a_phone_with_nothing_overlapping_it_is_untouched(self):
        phone = _phone(0.45, [50, 50, 110, 180])

        assert _suppress_overlapping_phones([phone]) == [phone]

    def test_a_person_never_suppresses_a_phone(self):
        """A phone is held by someone, so it sits inside the person box."""
        person = DetectedObject(label="person", confidence=0.95, bbox=[0, 0, 400, 400])
        phone = _phone(0.52, [150, 150, 210, 280])

        kept = _suppress_overlapping_phones([person, phone])

        assert {o.label for o in kept} == {"person", "cell_phone"}


class TestRemoteAlias:
    def test_remote_is_held_to_a_higher_bar_than_a_named_phone(self):
        """
        `remote` is our inference that the object is a phone, not the model's.
        It has to clear a much higher bar before it can accuse anyone.
        """
        named = _floor_for("cell_phone", "cell phone")
        inferred = _floor_for("cell_phone", "remote")

        assert inferred > named
        assert inferred == settings.REMOTE_AS_PHONE_CONFIDENCE_THRESHOLD

    def test_the_observed_confidence_would_no_longer_be_reported_as_a_remote(self):
        """0.55 cleared the old 0.28 floor. It must not clear the remote floor."""
        assert 0.55 < _floor_for("cell_phone", "remote")

    def test_a_genuine_phone_class_hit_is_unaffected(self):
        assert 0.55 >= _floor_for("cell_phone", "cell phone")
