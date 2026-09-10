"""
Report generation and retrieval.

Called by the Next.js server (never the browser) once an attempt is submitted.
The endpoint is idempotent: regenerating replaces the stored report rather than
accumulating them, so a retry after a timeout is safe.
"""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, Header, HTTPException, status
from fastapi.responses import Response
from pydantic import BaseModel

from app.ai import report_generator
from app.core.logging import get_logger
from app.database import supabase_client
from app.database.supabase_client import SupabaseUnavailable
from app.reports import pdf_report

logger = get_logger(__name__)
router = APIRouter()


class GenerateReportRequest(BaseModel):
    attempt_id: str


class ReportResponse(BaseModel):
    attempt_id: str
    risk_score: int
    summary: str
    body: str
    ai_generated: bool
    model: str | None = None


@router.post("/reports/generate", response_model=ReportResponse)
async def generate_report(payload: GenerateReportRequest) -> ReportResponse:
    """
    Build the proctoring report for one finished attempt.

    Everything comes from the database snapshot — the language model is handed
    a structured payload and never queries anything itself.
    """
    try:
        snapshot = await asyncio.to_thread(
            supabase_client.attempt_snapshot, payload.attempt_id
        )
    except SupabaseUnavailable as exc:
        logger.error("cannot generate report: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Proctoring storage is not configured.",
        ) from exc

    if snapshot is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Attempt not found."
        )

    attempt = snapshot.get("attempt") or {}
    if attempt.get("status") not in {"SUBMITTED", "AUTO_SUBMITTED"}:
        # Generating mid-exam would produce a report of a partial timeline and
        # bake in a risk score that is still changing.
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The attempt has not been submitted yet.",
        )

    # Generation is blocking (a network call to Gemini), so it runs off the
    # event loop.
    report = await asyncio.to_thread(report_generator.generate, snapshot)

    saved = await asyncio.to_thread(
        supabase_client.save_report,
        payload.attempt_id,
        risk_score=report["risk_score"],
        summary=report["summary"],
        body=report["body"],
        source_data=report["source_data"],
        model=report["model"],
        ai_generated=report["ai_generated"],
    )
    if saved is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="The report was generated but could not be saved.",
        )

    return ReportResponse(
        attempt_id=payload.attempt_id,
        risk_score=report["risk_score"],
        summary=report["summary"],
        body=report["body"],
        ai_generated=report["ai_generated"],
        model=report["model"],
    )


# ---------------------------------------------------------------------
# PDF
# ---------------------------------------------------------------------


def _require_staff(authorization: str | None) -> dict:
    """
    Resolve a Bearer token to an approved TEACHER or ADMIN.

    Identity is proved by the token, not asserted by the caller. Next.js
    forwards the teacher's own Supabase access token rather than calling with a
    shared secret, so a compromised backend URL is not by itself enough to pull
    a student's report.
    """
    token = ""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required."
        )

    user = supabase_client.verify_access_token(token)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session."
        )

    role = supabase_client.user_role(user["id"])
    if role not in {"TEACHER", "ADMIN"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Not permitted."
        )

    return {**user, "role": role}


@router.get("/reports/attempts/{attempt_id}/pdf")
async def attempt_report_pdf(
    attempt_id: str, authorization: str | None = Header(default=None)
) -> Response:
    """
    The printable report for one attempt.

    Two checks, both server-side: the token must belong to an approved teacher
    or admin, and a teacher must own the test the attempt belongs to. A teacher
    requesting a colleague's attempt gets the same 404 as one requesting an id
    that does not exist, so the endpoint cannot be used to discover attempts.
    """
    try:
        user = await asyncio.to_thread(_require_staff, authorization)

        auth = await asyncio.to_thread(supabase_client.attempt_authorisation, attempt_id)
        if auth is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Attempt not found."
            )
        if user["role"] != "ADMIN" and auth.get("teacher_id") != user["id"]:
            logger.warning(
                "user %s requested a PDF for attempt %s owned by %s",
                user["id"],
                attempt_id,
                auth.get("teacher_id"),
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Attempt not found."
            )

        snapshot = await asyncio.to_thread(
            supabase_client.attempt_snapshot, attempt_id
        )
    except SupabaseUnavailable as exc:
        logger.error("cannot render report PDF: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Proctoring storage is not configured.",
        ) from exc

    if snapshot is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attempt not found.")

    report = await asyncio.to_thread(supabase_client.load_report, attempt_id)
    review = await asyncio.to_thread(supabase_client.load_review, attempt_id)

    reviewer_name: str | None = None
    if review and review.get("reviewed_by"):
        reviewer_name = await asyncio.to_thread(
            supabase_client.profile_name, str(review["reviewed_by"])
        )

    # Rendering is CPU-bound and synchronous; off the event loop it goes.
    try:
        pdf = await asyncio.to_thread(
            pdf_report.build_pdf, snapshot, report, review, reviewer_name
        )
    except Exception as exc:  # pragma: no cover - defensive
        logger.exception("failed to render PDF for attempt %s", attempt_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="The report could not be rendered.",
        ) from exc

    filename = pdf_report.filename_for(snapshot)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            # A proctoring report is personal data about a named student.
            "Cache-Control": "private, no-store",
        },
    )
