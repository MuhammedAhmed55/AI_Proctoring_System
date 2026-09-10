"""
The printable proctoring report.

Rendered on the backend rather than in the browser for three reasons: the data
is already here (the snapshot RPC returns everything in one read), a
server-rendered document cannot be altered by a page script before printing,
and a PDF produced from the database is the same document every time it is
generated — which matters when it may end up attached to an academic
disciplinary record.

The tone is fixed by the same rule that governs the on-screen report and the
language-model prompt: this document describes what the system OBSERVED. It
does not conclude that anyone cheated, and it says so on the page. The decision
section reproduces the teacher's own recorded judgement, attributed to them.
"""

from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import Any

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.core.logging import get_logger

logger = get_logger(__name__)

# Matched to the app's own bands so a teacher reading the PDF and the screen
# sees the same words for the same number.
_INK = colors.HexColor("#18181b")
_MUTED = colors.HexColor("#71717a")
_LINE = colors.HexColor("#e4e4e7")
_PANEL = colors.HexColor("#fafafa")
_HIGH = colors.HexColor("#b91c1c")
_MEDIUM = colors.HexColor("#b45309")
_LOW = colors.HexColor("#0369a1")
_NONE = colors.HexColor("#047857")

EVENT_LABELS = {
    "PHONE_DETECTED": "Phone detected",
    "BOOK_DETECTED": "Book or notes detected",
    "MULTIPLE_FACE_DETECTED": "More than one person detected",
    "FACE_ABSENT": "Face not visible",
    "LOOKING_AWAY": "Looking away from the screen",
    "TAB_SWITCH": "Switched away from the exam tab",
    "FULLSCREEN_EXIT": "Left fullscreen",
    "CAMERA_DISABLED": "Camera stopped",
}

DECISION_LABELS = {
    "ACCEPTED": "Accepted",
    "REJECTED": "Rejected",
    "FLAGGED": "Flagged for further review",
}

DISCLAIMER = (
    "This report lists automated detections made by a computer-vision system during the "
    "attempt. Detections are observations, not findings: every detector has a false-positive "
    "rate, and ordinary events — a person passing behind the candidate, a lighting change, "
    "a camera fault — can produce them. The review priority score ranks attempts for human "
    "attention and is not a measure of whether any rule was broken. No part of this document "
    "constitutes a determination of academic misconduct; that determination rests with the "
    "examiner."
)


def _band(score: int) -> tuple[str, colors.Color]:
    if score >= 70:
        return "High", _HIGH
    if score >= 35:
        return "Medium", _MEDIUM
    if score > 0:
        return "Low", _LOW
    return "None", _NONE


def _fmt_dt(value: Any) -> str:
    """Timestamps come from Postgres as ISO strings. Rendered in UTC."""
    if not value:
        return "—"
    try:
        text = str(value).replace("Z", "+00:00")
        parsed = datetime.fromisoformat(text)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc).strftime("%d %b %Y, %H:%M:%S UTC")
    except (ValueError, TypeError):
        return str(value)


def _fmt_clock(value: Any, started: Any) -> str:
    """Offset from the start of the attempt, for the timeline column."""
    try:
        a = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        b = datetime.fromisoformat(str(started).replace("Z", "+00:00"))
        seconds = int((a - b).total_seconds())
        if seconds < 0:
            return "—"
        return f"{seconds // 60:02d}:{seconds % 60:02d}"
    except (ValueError, TypeError):
        return "—"


def _styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle(
            "title", parent=base["Title"], fontSize=18, leading=22,
            textColor=_INK, alignment=TA_LEFT, spaceAfter=2,
        ),
        "subtitle": ParagraphStyle(
            "subtitle", parent=base["Normal"], fontSize=9.5, leading=13, textColor=_MUTED,
        ),
        "h2": ParagraphStyle(
            "h2", parent=base["Heading2"], fontSize=11.5, leading=15,
            textColor=_INK, spaceBefore=14, spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "body", parent=base["Normal"], fontSize=9.5, leading=14, textColor=_INK,
        ),
        "muted": ParagraphStyle(
            "muted", parent=base["Normal"], fontSize=8.5, leading=12, textColor=_MUTED,
        ),
        "cell": ParagraphStyle(
            "cell", parent=base["Normal"], fontSize=8.5, leading=11.5, textColor=_INK,
        ),
    }


def _panel(rows: list[list[Any]], widths: list[float]) -> Table:
    table = Table(rows, colWidths=widths, hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.5, _LINE),
                ("BACKGROUND", (0, 0), (-1, 0), _PANEL),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return table


def _escape(text: Any) -> str:
    """Paragraph parses a mini-markup, so user text must not be read as tags."""
    return (
        str(text if text is not None else "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def build_pdf(
    snapshot: dict,
    report: dict | None = None,
    review: dict | None = None,
    reviewer_name: str | None = None,
) -> bytes:
    """
    Render one attempt to PDF bytes.

    `snapshot` is proctoring_attempt_snapshot()'s output. `report` and `review`
    are optional: an attempt that was never proctored, or never judged, still
    produces a complete document that says so, rather than failing.
    """
    st = _styles()
    attempt = snapshot.get("attempt") or {}
    student = snapshot.get("student") or {}
    test = snapshot.get("test") or {}
    counters = snapshot.get("counters") or {}
    events = snapshot.get("events") or []

    risk = int(report.get("risk_score") if report else attempt.get("risk_score") or 0)
    band_label, band_colour = _band(risk)

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=18 * mm,
        title=f"Proctoring report — {student.get('name') or 'Attempt'}",
        author="ProctorAI",
        subject=f"Proctoring report for {test.get('title') or 'an assessment'}",
    )

    flow: list[Any] = []

    # --- header -------------------------------------------------------
    flow.append(Paragraph("Proctoring report", st["title"]))
    flow.append(
        Paragraph(
            f"{_escape(test.get('title') or '—')} · "
            f"{_escape(test.get('subject_code') or '—')} · "
            f"Section {_escape(test.get('section') or '—')}",
            st["subtitle"],
        )
    )
    flow.append(Spacer(1, 4))
    flow.append(HRFlowable(width="100%", thickness=0.6, color=_LINE, spaceAfter=10))

    # --- candidate and attempt ---------------------------------------
    content_width = doc.width
    half = content_width / 2
    flow.append(Paragraph("Attempt", st["h2"]))
    flow.append(
        _panel(
            [
                [Paragraph("<b>Field</b>", st["cell"]), Paragraph("<b>Value</b>", st["cell"])],
                [Paragraph("Candidate", st["cell"]),
                 Paragraph(_escape(student.get("name") or "—"), st["cell"])],
                [Paragraph("Assessment", st["cell"]),
                 Paragraph(_escape(test.get("title") or "—"), st["cell"])],
                [Paragraph("Subject", st["cell"]),
                 Paragraph(
                     f"{_escape(test.get('subject') or '—')} "
                     f"({_escape(test.get('subject_code') or '—')})",
                     st["cell"],
                 )],
                [Paragraph("Started", st["cell"]),
                 Paragraph(_fmt_dt(attempt.get("started_at")), st["cell"])],
                [Paragraph("Submitted", st["cell"]),
                 Paragraph(_fmt_dt(attempt.get("submitted_at")), st["cell"])],
                [Paragraph("Status", st["cell"]),
                 Paragraph(_escape(attempt.get("status") or "—"), st["cell"])],
                [Paragraph("Score", st["cell"]),
                 Paragraph(
                     f"{attempt.get('score') if attempt.get('score') is not None else '—'}"
                     f" / {attempt.get('total_marks') if attempt.get('total_marks') is not None else '—'}",
                     st["cell"],
                 )],
            ],
            [half * 0.6, content_width - half * 0.6],
        )
    )

    # --- review priority ---------------------------------------------
    flow.append(Paragraph("Review priority", st["h2"]))
    priority = Table(
        [
            [
                Paragraph(
                    f'<font size="20" color="{band_colour.hexval()}"><b>{risk}</b></font>'
                    f'<font size="10" color="{_MUTED.hexval()}">/100</font>',
                    st["body"],
                ),
                Paragraph(
                    f'<font color="{band_colour.hexval()}"><b>{band_label}</b></font><br/>'
                    f'<font size="8" color="{_MUTED.hexval()}">'
                    "Ranks this attempt for human attention. Not a measure of misconduct."
                    "</font>",
                    st["body"],
                ),
            ]
        ],
        colWidths=[28 * mm, content_width - 28 * mm],
        hAlign="LEFT",
    )
    priority.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.5, _LINE),
                ("BACKGROUND", (0, 0), (-1, -1), _PANEL),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    flow.append(priority)

    # --- detection counts --------------------------------------------
    flow.append(Paragraph("Detection counts", st["h2"]))
    labels = [
        ("Tab switches", "tab_violations"),
        ("Phone detections", "phone_detections"),
        ("Book / notes detections", "book_detections"),
        ("Multiple-person detections", "multiple_face_detections"),
        ("Looking-away events", "looking_away_events"),
        ("Face-absent events", "face_absent_events"),
    ]
    count_rows = [[Paragraph("<b>Detection</b>", st["cell"]), Paragraph("<b>Count</b>", st["cell"])]]
    count_rows += [
        [Paragraph(label, st["cell"]), Paragraph(str(counters.get(key, 0)), st["cell"])]
        for label, key in labels
    ]
    flow.append(_panel(count_rows, [content_width - 25 * mm, 25 * mm]))

    # --- narrative ----------------------------------------------------
    flow.append(Paragraph("Summary", st["h2"]))
    if report:
        flow.append(Paragraph(_escape(report.get("summary") or ""), st["body"]))
        flow.append(Spacer(1, 6))
        origin = (
            f"Written by {_escape(report.get('model') or 'a language model')}"
            if report.get("ai_generated")
            else "Generated from the recorded data without a language model"
        )
        flow.append(Paragraph(f"{origin} · {_fmt_dt(report.get('generated_at'))}", st["muted"]))
        flow.append(Spacer(1, 8))
        for block in str(report.get("body") or "").split("\n\n"):
            if block.strip():
                flow.append(Paragraph(_escape(block.strip()).replace("\n", "<br/>"), st["body"]))
                flow.append(Spacer(1, 6))
    else:
        flow.append(
            Paragraph(
                "No proctoring report was generated for this attempt. This is expected when "
                "the assessment was not proctored.",
                st["muted"],
            )
        )

    # --- timeline -----------------------------------------------------
    flow.append(PageBreak())
    flow.append(Paragraph(f"Event timeline ({len(events)})", st["h2"]))
    if events:
        started = attempt.get("started_at")
        rows = [
            [
                Paragraph("<b>At</b>", st["cell"]),
                Paragraph("<b>Time</b>", st["cell"]),
                Paragraph("<b>Detection</b>", st["cell"]),
                Paragraph("<b>Duration</b>", st["cell"]),
                Paragraph("<b>Confidence</b>", st["cell"]),
                Paragraph("<b>Severity</b>", st["cell"]),
            ]
        ]
        for event in events:
            duration = event.get("duration_seconds")
            confidence = event.get("confidence")
            rows.append(
                [
                    Paragraph(_fmt_clock(event.get("occurred_at"), started), st["cell"]),
                    Paragraph(_fmt_dt(event.get("occurred_at")).replace(" UTC", ""), st["cell"]),
                    Paragraph(
                        _escape(EVENT_LABELS.get(event.get("kind"), event.get("kind"))),
                        st["cell"],
                    ),
                    Paragraph(f"{float(duration):.1f}s" if duration is not None else "—", st["cell"]),
                    Paragraph(
                        f"{round(float(confidence) * 100)}%" if confidence is not None else "—",
                        st["cell"],
                    ),
                    Paragraph(_escape(event.get("severity") or "—").title(), st["cell"]),
                ]
            )
        widths = [14 * mm, 34 * mm, 0, 18 * mm, 22 * mm, 20 * mm]
        widths[2] = content_width - sum(widths)
        flow.append(_panel(rows, widths))
    else:
        flow.append(
            Paragraph("No proctoring events were recorded during this attempt.", st["muted"])
        )

    # --- evidence -----------------------------------------------------
    flow.append(Paragraph("Evidence", st["h2"]))
    # Stated rather than omitted. A report that quietly has no evidence section
    # reads as though none was needed; this says what the system does and does
    # not retain.
    flow.append(
        Paragraph(
            "No evidence images are available. This system analyses video frames in memory "
            "and discards them immediately — no image of the candidate is stored at any "
            "point. The records above are the complete evidentiary basis for this report.",
            st["body"],
        )
    )

    # --- teacher decision ---------------------------------------------
    decision_flow: list[Any] = [Paragraph("Examiner's decision", st["h2"])]
    if review and review.get("decision"):
        decision_flow.append(
            _panel(
                [
                    [Paragraph("<b>Field</b>", st["cell"]), Paragraph("<b>Value</b>", st["cell"])],
                    [
                        Paragraph("Decision", st["cell"]),
                        Paragraph(
                            f"<b>{_escape(DECISION_LABELS.get(review['decision'], review['decision']))}</b>",
                            st["cell"],
                        ),
                    ],
                    [Paragraph("Recorded by", st["cell"]),
                     Paragraph(_escape(reviewer_name or "—"), st["cell"])],
                    [Paragraph("Recorded at", st["cell"]),
                     Paragraph(_fmt_dt(review.get("decided_at")), st["cell"])],
                    [
                        Paragraph("Comments", st["cell"]),
                        Paragraph(
                            _escape(review.get("comments") or "—").replace("\n", "<br/>"),
                            st["cell"],
                        ),
                    ],
                ],
                [half * 0.6, content_width - half * 0.6],
            )
        )
    else:
        decision_flow.append(
            Paragraph(
                "No decision has been recorded for this attempt. The report is unreviewed.",
                st["muted"],
            )
        )
    flow.append(KeepTogether(decision_flow))

    # --- disclaimer ----------------------------------------------------
    flow.append(Spacer(1, 14))
    flow.append(HRFlowable(width="100%", thickness=0.6, color=_LINE, spaceAfter=8))
    flow.append(Paragraph("<b>How to read this report</b>", st["muted"]))
    flow.append(Spacer(1, 3))
    flow.append(Paragraph(DISCLAIMER, st["muted"]))

    generated_at = datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")

    def _footer(canvas, document) -> None:
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(_MUTED)
        canvas.drawString(
            document.leftMargin,
            10 * mm,
            f"ProctorAI · generated {generated_at} · attempt {attempt.get('id', '')}",
        )
        canvas.drawRightString(
            document.pagesize[0] - document.rightMargin, 10 * mm, f"Page {canvas.getPageNumber()}"
        )
        canvas.restoreState()

    doc.build(flow, onFirstPage=_footer, onLaterPages=_footer)
    return buffer.getvalue()


def filename_for(snapshot: dict) -> str:
    """A stable, filesystem-safe name for the download."""
    student = ((snapshot.get("student") or {}).get("name") or "attempt").strip()
    test = ((snapshot.get("test") or {}).get("title") or "report").strip()
    safe = "".join(
        c if c.isalnum() or c in "-_ " else "" for c in f"{student} - {test}"
    ).strip()
    return (safe.replace(" ", "_") or "proctoring_report") + ".pdf"
