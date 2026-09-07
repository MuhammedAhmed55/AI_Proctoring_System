"""
Report generation and retrieval.

Called by the Next.js server (never the browser) once an attempt is submitted.
The endpoint is idempotent: regenerating replaces the stored report rather than
accumulating them, so a retry after a timeout is safe.
"""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

from app.ai import report_generator
from app.core.logging import get_logger
from app.database import supabase_client
from app.database.supabase_client import SupabaseUnavailable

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
