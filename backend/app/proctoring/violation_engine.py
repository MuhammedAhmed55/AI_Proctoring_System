"""
Turns per-frame observations into violation events.

This is the module that keeps the database honest. The detectors report what
they see in a single frame at 5fps; without temporal logic, a phone visible for
five seconds would produce twenty-five identical rows and a teacher would face
a wall of noise.

The rule this enforces:

    condition appears  -> start a candidate, do NOT record anything
    condition persists -> once past its threshold, open ONE event
    condition clears   -> close the event, stamp its real duration
    condition returns  -> refused until the cooldown expires

Nothing here talks to the database or the models. It receives observations and
emits event transitions; the caller decides what to do with them.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from enum import Enum

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class EventKind(str, Enum):
    """Mirrors public.proctoring_event_kind (migrations 018 and 021)."""

    PHONE_DETECTED = "PHONE_DETECTED"
    BOOK_DETECTED = "BOOK_DETECTED"
    # Reused for "more than one person in frame" — the same concern the teacher
    # already toggles and thresholds, rather than a second overlapping kind.
    MULTIPLE_FACE_DETECTED = "MULTIPLE_FACE_DETECTED"
    FACE_ABSENT = "FACE_ABSENT"
    LOOKING_AWAY = "LOOKING_AWAY"
    CAMERA_DISABLED = "CAMERA_DISABLED"


class Severity(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"


_SEVERITY = {
    EventKind.PHONE_DETECTED: Severity.HIGH,
    EventKind.MULTIPLE_FACE_DETECTED: Severity.HIGH,
    EventKind.CAMERA_DISABLED: Severity.HIGH,
    EventKind.FACE_ABSENT: Severity.MEDIUM,
    EventKind.BOOK_DETECTED: Severity.MEDIUM,
    EventKind.LOOKING_AWAY: Severity.LOW,
}


class Phase(str, Enum):
    """
    Where an event is in its life.

    Named states rather than a scattering of booleans, because the whole point
    of this module is that a detection is not a violation until it has earned
    it, and the stages between those two things need to be nameable.
    """

    # Seen, but not yet for long enough or in enough frames to count.
    CONFIRMING = "CONFIRMING"
    # Confirmed and running. One event, however long it lasts.
    ACTIVE = "ACTIVE"
    # Momentarily undetected, inside the recovery window. Still one event.
    RECOVERING = "RECOVERING"
    # Finished, with a real duration.
    CLOSED = "CLOSED"


@dataclass
class ViolationEvent:
    """An opened or closed event. Duration is real elapsed time, not frame count."""

    kind: EventKind
    severity: Severity
    started_at: float
    confidence: float | None = None
    metadata: dict = field(default_factory=dict)
    ended_at: float | None = None
    phase: Phase = Phase.ACTIVE
    # How many separate frames observed the condition. Recorded because "seen
    # in 14 frames over 6 seconds" and "seen in 2" are very different things
    # for a teacher weighing a marginal detection.
    frames: int = 0
    # Evidence captured while this event was open, filled in by the pipeline.
    # Held here rather than written immediately because the database row this
    # must reference does not exist until the event closes.
    evidence: list = field(default_factory=list)
    last_evidence_at: float | None = None

    @property
    def duration(self) -> float:
        return (self.ended_at or time.monotonic()) - self.started_at


@dataclass
class _Track:
    """Per-condition state. One of these per event kind, per session."""

    # When the condition was first seen in the current run. None = not present.
    first_seen: float | None = None
    # The most recent frame that actually saw it, so a run that ends inside the
    # recovery window is stamped with the time it really stopped rather than
    # the time we gave up waiting for it.
    last_present: float | None = None
    # Frames in this run that saw the condition, and consecutive ones that did
    # not. The second is what the recovery window counts against.
    present_frames: int = 0
    absent_frames: int = 0
    # Set once the run passes its threshold and an event is opened.
    open_event: ViolationEvent | None = None
    # When the last event of this kind closed, for the cooldown.
    last_closed: float | None = None
    # Best confidence seen during the current run.
    peak_confidence: float | None = None
    peak_metadata: dict = field(default_factory=dict)

    def reset_run(self) -> None:
        self.first_seen = None
        self.last_present = None
        self.present_frames = 0
        self.absent_frames = 0
        self.peak_confidence = None
        self.peak_metadata = {}


@dataclass(frozen=True)
class Thresholds:
    """
    Per-test durations, sourced from test_proctoring_settings so a live exam
    uses the configuration it was published with. Falls back to the env
    defaults when a test has no row.
    """

    looking_away: float = settings.LOOKING_AWAY_THRESHOLD
    face_absence: float = settings.FACE_ABSENCE_THRESHOLD
    object_persistence: float = settings.OBJECT_PERSISTENCE_THRESHOLD
    multiple_person: float = settings.MULTIPLE_PERSON_THRESHOLD
    cooldown: float = settings.EVENT_COOLDOWN_SECONDS
    object_confirm_frames: int = settings.OBJECT_CONFIRMATION_FRAMES
    object_recovery_frames: int = settings.OBJECT_RECOVERY_FRAMES

    @classmethod
    def from_settings_row(cls, row: dict | None) -> "Thresholds":
        if not row:
            return cls()
        return cls(
            looking_away=float(
                row.get("looking_away_seconds") or settings.LOOKING_AWAY_THRESHOLD
            ),
            face_absence=float(
                row.get("face_absence_seconds") or settings.FACE_ABSENCE_THRESHOLD
            ),
        )


@dataclass(frozen=True)
class EnabledDetectors:
    """
    Which detectors this test switched on. A disabled detector is not merely
    hidden — its observations are discarded before the engine sees them, so a
    test with phone detection off can never accrue a phone event.
    """

    camera: bool = True
    phone: bool = True
    book: bool = True
    multiple_face: bool = True

    @classmethod
    def from_settings_row(cls, row: dict | None) -> "EnabledDetectors":
        if not row:
            return cls()
        return cls(
            camera=bool(row.get("camera_enabled", True)),
            phone=bool(row.get("phone_detection", True)),
            book=bool(row.get("book_detection", True)),
            multiple_face=bool(row.get("multiple_face_detection", True)),
        )


class ViolationEngine:
    """
    One per session. Holds the temporal state for every condition.

    `observe()` is called once per processed frame and returns the events that
    opened or closed as a result — usually none.
    """

    def __init__(
        self,
        thresholds: Thresholds | None = None,
        detectors: EnabledDetectors | None = None,
    ) -> None:
        self.thresholds = thresholds or Thresholds()
        self.detectors = detectors or EnabledDetectors()
        self._tracks: dict[EventKind, _Track] = {kind: _Track() for kind in EventKind}

    # -- the single decision point ------------------------------------
    def _update(
        self,
        kind: EventKind,
        present: bool,
        now: float,
        threshold: float,
        confidence: float | None = None,
        metadata: dict | None = None,
        confirm_frames: int = 1,
        recovery_frames: int = 0,
    ) -> tuple[ViolationEvent | None, ViolationEvent | None]:
        """
        Advance one condition by one frame.

        Returns (opened, closed) - either or both may be None. This is the only
        place an event is created or completed, so the debounce, threshold,
        confirmation, recovery and cooldown rules cannot be bypassed by adding
        a new detector.

        Four gates, and a detection must clear all of them:

          threshold       the condition has held for this many seconds
          confirm_frames  and was seen in this many separate frames
          recovery_frames once open, it survives this many missed frames
          cooldown        and the same kind cannot reopen immediately after

        `confirm_frames` exists because a duration alone is not enough when
        detection is intermittent: at 2.5 detections a second, one hit followed
        by a gap and another hit spans two seconds without the object having
        been reliably present. `recovery_frames` is the mirror image - a phone
        held steadily still drops out of individual frames, and without it that
        single detection becomes a string of short events.
        """
        track = self._tracks[kind]
        opened: ViolationEvent | None = None
        closed: ViolationEvent | None = None

        if present:
            track.absent_frames = 0
            if track.first_seen is None:
                track.first_seen = now
                track.peak_confidence = confidence
                track.peak_metadata = metadata or {}
            elif confidence is not None and (
                track.peak_confidence is None or confidence > track.peak_confidence
            ):
                # Report the frame that saw it most clearly, not the first.
                track.peak_confidence = confidence
                track.peak_metadata = metadata or {}

            track.present_frames += 1
            track.last_present = now

            if track.open_event is not None:
                # Already running; a recovering event is back to active.
                track.open_event.phase = Phase.ACTIVE
                track.open_event.frames = track.present_frames
                track.open_event.confidence = track.peak_confidence
                return None, None

            held_for = now - track.first_seen
            cooling = (
                track.last_closed is not None
                and (now - track.last_closed) < self.thresholds.cooldown
            )

            if (
                held_for >= threshold
                and track.present_frames >= max(1, confirm_frames)
                and not cooling
            ):
                track.open_event = ViolationEvent(
                    kind=kind,
                    severity=_SEVERITY[kind],
                    started_at=track.first_seen,
                    confidence=track.peak_confidence,
                    metadata=dict(track.peak_metadata),
                    phase=Phase.ACTIVE,
                    frames=track.present_frames,
                )
                opened = track.open_event
        else:
            if track.first_seen is None and track.open_event is None:
                # Nothing in flight; nothing to do.
                return None, None

            track.absent_frames += 1
            if track.absent_frames <= max(0, recovery_frames):
                # Inside the recovery window. Hold the state rather than
                # tearing it down, so a flicker in detection does not split one
                # violation into several.
                if track.open_event is not None:
                    track.open_event.phase = Phase.RECOVERING
                return None, None

            if track.open_event is not None:
                # Stamped with the last frame that actually saw it, so the
                # recovery window does not inflate every duration.
                track.open_event.ended_at = track.last_present or now
                track.open_event.confidence = track.peak_confidence
                track.open_event.frames = track.present_frames
                track.open_event.phase = Phase.CLOSED
                closed = track.open_event
                track.open_event = None
                track.last_closed = now

            # Reset the run whether or not an event was open, so a flicker
            # below the threshold does not accumulate towards one.
            track.reset_run()

        return opened, closed

    def observe(
        self,
        *,
        face_detected: bool,
        looking_away: bool,
        face_available: bool,
        person_count: int,
        objects_available: bool,
        phone_confidence: float | None,
        phone_bbox: list[int] | None,
        book_confidence: float | None,
        book_bbox: list[int] | None,
        now: float | None = None,
    ) -> tuple[list[ViolationEvent], list[ViolationEvent]]:
        """
        Feed one frame's observations in; get back (opened, closed).

        `*_available` flags matter: when a detector could not run, its
        conditions are left untouched rather than treated as absent. Otherwise
        a model failing to load would silently close every open event and then
        report a clean exam.
        """
        now = now if now is not None else time.monotonic()
        opened: list[ViolationEvent] = []
        closed: list[ViolationEvent] = []

        def apply(result: tuple[ViolationEvent | None, ViolationEvent | None]) -> None:
            if result[0]:
                opened.append(result[0])
            if result[1]:
                closed.append(result[1])

        if face_available and self.detectors.camera:
            apply(
                self._update(
                    EventKind.FACE_ABSENT,
                    present=not face_detected,
                    now=now,
                    threshold=self.thresholds.face_absence,
                )
            )
            apply(
                self._update(
                    EventKind.LOOKING_AWAY,
                    # Only meaningful while a face is actually visible; absence
                    # is its own condition and should not count as both.
                    present=face_detected and looking_away,
                    now=now,
                    threshold=self.thresholds.looking_away,
                )
            )

        if objects_available:
            if self.detectors.multiple_face:
                apply(
                    self._update(
                        EventKind.MULTIPLE_FACE_DETECTED,
                        present=person_count > 1,
                        now=now,
                        threshold=self.thresholds.multiple_person,
                        confidence=None,
                        metadata={"person_count": person_count},
                        confirm_frames=self.thresholds.object_confirm_frames,
                        recovery_frames=self.thresholds.object_recovery_frames,
                    )
                )
            # Object detections get both gates. They are the noisiest signal
            # in the system: small objects drop in and out of individual
            # frames, so a lone hit must not open an event and a lone miss must
            # not close one.
            if self.detectors.phone:
                apply(
                    self._update(
                        EventKind.PHONE_DETECTED,
                        present=phone_confidence is not None,
                        now=now,
                        threshold=self.thresholds.object_persistence,
                        confidence=phone_confidence,
                        metadata={"bbox": phone_bbox} if phone_bbox else {},
                        confirm_frames=self.thresholds.object_confirm_frames,
                        recovery_frames=self.thresholds.object_recovery_frames,
                    )
                )
            if self.detectors.book:
                apply(
                    self._update(
                        EventKind.BOOK_DETECTED,
                        present=book_confidence is not None,
                        now=now,
                        threshold=self.thresholds.object_persistence,
                        confidence=book_confidence,
                        metadata={"bbox": book_bbox} if book_bbox else {},
                        confirm_frames=self.thresholds.object_confirm_frames,
                        recovery_frames=self.thresholds.object_recovery_frames,
                    )
                )

        return opened, closed

    def active_events(self) -> list[ViolationEvent]:
        """
        Events currently open, including ones inside their recovery window.

        Exposed so the pipeline can offer a long-running violation another
        evidence frame without this module needing to know that evidence
        exists.
        """
        return [t.open_event for t in self._tracks.values() if t.open_event is not None]

    def finalise(self, now: float | None = None) -> list[ViolationEvent]:
        """
        Close everything still open, for when the exam ends mid-condition.

        Without this, a student who submits while their phone is in frame would
        leave an event with no duration and the teacher would never see it.
        """
        now = now if now is not None else time.monotonic()
        closed: list[ViolationEvent] = []
        for track in self._tracks.values():
            if track.open_event is not None:
                track.open_event.ended_at = now
                track.open_event.frames = track.present_frames
                track.open_event.phase = Phase.CLOSED
                closed.append(track.open_event)
                track.open_event = None
                track.last_closed = now
            track.reset_run()
        return closed
