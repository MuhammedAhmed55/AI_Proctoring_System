"""
Tests for the printable report.

Two things are worth guarding here. The first is that the renderer survives the
shapes it will actually meet — an unproctored attempt with no report, an
attempt with no events, a decision that was never recorded — because those are
the cases where a crash would be discovered by a teacher rather than by a test.

The second is the language rule. The report must never assert misconduct, and
that is easy to violate by accident when editing prose. The check is on the
extracted text of the finished PDF, not on the source, so it holds however the
sentence was assembled.
"""

from __future__ import annotations

import logging
import re

import pytest

from app.reports import pdf_report

pdfminer = pytest.importorskip(
    "pdfminer.high_level", reason="pdfminer.six not installed; text assertions skipped"
)


SNAPSHOT = {
    "attempt": {
        "id": "11111111-1111-1111-1111-111111111111",
        "status": "SUBMITTED",
        "started_at": "2026-03-02T09:00:00+00:00",
        "submitted_at": "2026-03-02T09:45:00+00:00",
        "score": 17,
        "total_marks": 20,
        "flagged": True,
        "risk_score": 48,
    },
    "student": {"name": "Ayesha Khan"},
    "test": {
        "title": "Midterm 1",
        "subject": "Operating Systems",
        "subject_code": "CS-301",
        "section": "A",
        "scheduled_at": "2026-03-02T09:00:00+00:00",
        "duration_minutes": 60,
    },
    "counters": {
        "tab_violations": 2,
        "phone_detections": 1,
        "book_detections": 0,
        "multiple_face_detections": 1,
        "looking_away_events": 4,
        "face_absent_events": 0,
    },
    "settings": {"camera_enabled": True},
    "events": [
        {
            "kind": "LOOKING_AWAY",
            "occurred_at": "2026-03-02T09:06:30+00:00",
            "confidence": None,
            "duration_seconds": 3.4,
            "severity": "LOW",
            "metadata": {},
        },
        {
            "kind": "PHONE_DETECTED",
            "occurred_at": "2026-03-02T09:18:02+00:00",
            "confidence": 0.83,
            "duration_seconds": 5.0,
            "severity": "HIGH",
            "metadata": {},
        },
    ],
}

REPORT = {
    "attempt_id": SNAPSHOT["attempt"]["id"],
    "risk_score": 48,
    "summary": "Four looking-away events and one phone detection were recorded.",
    "body": "Observations\n\nA phone-shaped object was detected once.\n\nContext\n\nThe camera remained active throughout.",
    "ai_generated": True,
    "model": "gemini-2.0-flash",
    "generated_at": "2026-03-02T09:46:11+00:00",
}


# pdfminer logs every PDF operator at DEBUG, which buries a real failure in
# thousands of lines of captured output.
logging.getLogger("pdfminer").setLevel(logging.WARNING)


def extract(pdf: bytes) -> str:
    """
    The PDF's text with layout whitespace normalised.

    Extraction breaks lines wherever the renderer wrapped them, so a sentence
    in the source appears with newlines in arbitrary places. Collapsing runs of
    whitespace lets the assertions below test the WORDS rather than the line
    breaks, which are not what any of them care about.
    """
    import io

    return re.sub(r"\s+", " ", pdfminer.extract_text(io.BytesIO(pdf)))


def test_renders_a_pdf() -> None:
    pdf = pdf_report.build_pdf(SNAPSHOT, REPORT)
    assert pdf.startswith(b"%PDF-")
    assert len(pdf) > 1000


def test_includes_the_attempt_facts() -> None:
    text = extract(pdf_report.build_pdf(SNAPSHOT, REPORT))
    assert "Ayesha Khan" in text
    assert "Midterm 1" in text
    assert "CS-301" in text
    assert "17" in text and "20" in text


def test_lists_every_event() -> None:
    text = extract(pdf_report.build_pdf(SNAPSHOT, REPORT))
    assert "Phone detected" in text
    assert "Looking away from the screen" in text
    assert "Event timeline (2)" in text


def test_never_asserts_misconduct() -> None:
    """
    The whole document, including the prose the model wrote, must stay
    descriptive. Substring matching is deliberately blunt: a phrase that only
    appears inside a negation still fails, and rewording it is cheap.
    """
    text = extract(pdf_report.build_pdf(SNAPSHOT, REPORT)).lower()
    for banned in ("cheated", "cheating", "guilty", "misconduct occurred", "is dishonest"):
        assert banned not in text, f"report asserts misconduct: {banned!r}"


def test_states_the_limits_of_the_score() -> None:
    text = extract(pdf_report.build_pdf(SNAPSHOT, REPORT))
    assert "not a measure of whether any rule was broken" in text
    assert "rests with the examiner" in text


def test_is_honest_about_missing_evidence() -> None:
    """The requirement is an explicit statement, not a silently absent section."""
    text = extract(pdf_report.build_pdf(SNAPSHOT, REPORT))
    assert "No evidence images are available" in text


def test_unproctored_attempt_still_renders() -> None:
    snapshot = {**SNAPSHOT, "events": [], "counters": {}}
    snapshot["attempt"] = {**SNAPSHOT["attempt"], "risk_score": 0}
    text = extract(pdf_report.build_pdf(snapshot, None))
    assert "No proctoring report was generated" in text
    assert "No proctoring events were recorded" in text


def test_undecided_attempt_says_so() -> None:
    text = extract(pdf_report.build_pdf(SNAPSHOT, REPORT, None))
    assert "No decision has been recorded" in text


def test_records_the_teachers_decision_with_attribution() -> None:
    review = {
        "decision": "FLAGGED",
        "comments": "Asked the student to explain the second person in frame.",
        "decided_at": "2026-03-03T10:00:00+00:00",
        "reviewed_by": "22222222-2222-2222-2222-222222222222",
    }
    text = extract(pdf_report.build_pdf(SNAPSHOT, REPORT, review, "Dr Sana Iqbal"))
    assert "Flagged for further review" in text
    assert "Dr Sana Iqbal" in text
    assert "second person in frame" in text


def test_student_text_cannot_inject_markup() -> None:
    """
    Paragraph parses a mini-markup. A name containing tags must render as
    literal text rather than changing the document's formatting — or crashing
    the render, which is the likelier failure.
    """
    snapshot = {**SNAPSHOT, "student": {"name": "<b>Bold</b> & <font size='40'>Big</font>"}}
    text = extract(pdf_report.build_pdf(snapshot, REPORT))
    assert "<b>Bold</b>" in text


def test_missing_timestamps_do_not_crash() -> None:
    snapshot = {**SNAPSHOT}
    snapshot["attempt"] = {**SNAPSHOT["attempt"], "submitted_at": None, "score": None}
    snapshot["events"] = [
        {
            "kind": "TAB_SWITCH",
            "occurred_at": None,
            "confidence": None,
            "duration_seconds": None,
            "severity": None,
            "metadata": {},
        }
    ]
    pdf = pdf_report.build_pdf(snapshot, None)
    assert pdf.startswith(b"%PDF-")


@pytest.mark.parametrize(
    "score,label",
    [(0, "None"), (10, "Low"), (50, "Medium"), (90, "High")],
)
def test_risk_bands_match_the_ui(score: int, label: str) -> None:
    assert pdf_report._band(score)[0] == label


def test_filename_is_safe() -> None:
    name = pdf_report.filename_for(SNAPSHOT)
    assert name.endswith(".pdf")
    # No separators, no traversal — this value ends up in a header and a
    # browser's save dialog.
    assert not re.search(r"[/\\:*?\"<>|]", name)
    assert "Ayesha" in name


def test_filename_survives_a_hostile_name() -> None:
    snapshot = {**SNAPSHOT, "student": {"name": '../../etc/passwd"'}}
    name = pdf_report.filename_for(snapshot)
    assert ".." not in name.replace(".pdf", "")
    assert "/" not in name and '"' not in name
