"""
The backend's only door to the database.

Uses the service-role key, which bypasses RLS — so authorisation is this
layer's job, not the database's, and every function here is written on that
assumption. The WebSocket handler proves the caller owns the attempt BEFORE any
of these are reached; nothing below re-derives identity from a token.

Writes go through the SECURITY DEFINER functions in migration 022 rather than
raw table access, so the event log and the counters on test_attempts stay in
step exactly as they do for browser-reported events.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Any

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

try:  # pragma: no cover - import guard
    from supabase import Client, create_client

    _SUPABASE_IMPORT_ERROR: str | None = None
except Exception as exc:  # pragma: no cover - import guard
    Client = Any  # type: ignore[misc,assignment]
    create_client = None  # type: ignore[assignment]
    _SUPABASE_IMPORT_ERROR = str(exc)


class SupabaseUnavailable(RuntimeError):
    """Raised when the backend is not configured to reach the database."""


@lru_cache(maxsize=1)
def get_client() -> "Client":
    """One client for the process. Cached because construction is not free."""
    if create_client is None:
        raise SupabaseUnavailable(
            f"supabase-py is not installed: {_SUPABASE_IMPORT_ERROR}"
        )
    if not settings.supabase_configured:
        raise SupabaseUnavailable(
            "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for proctoring to run"
        )
    return create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)


def verify_access_token(access_token: str) -> dict | None:
    """
    Resolve a Supabase access token to a user.

    This is the identity half of WebSocket authorisation. A token the browser
    could not have obtained legitimately fails here, before any session state
    exists. Returns None rather than raising so the caller can close the socket
    with a clean policy-violation code.
    """
    if not access_token:
        return None

    # Deliberately outside the try below: a missing SUPABASE_URL is a server
    # misconfiguration, not a bad token, and must not be reported to a student
    # as "invalid token". It propagates so the socket can say so.
    client = get_client()

    try:
        response = client.auth.get_user(access_token)
    except Exception:
        logger.info("access token rejected", exc_info=True)
        return None

    user = getattr(response, "user", None)
    if user is None or not getattr(user, "id", None):
        return None
    return {"id": str(user.id), "email": getattr(user, "email", None)}


def load_attempt_context(attempt_id: str) -> dict | None:
    """
    The attempt, its test, and that test's proctoring settings.

    Returns None when the attempt does not exist. The caller compares
    student_id against the authenticated user — that comparison is what stops
    one student attaching a proctoring stream to another's attempt.
    """
    client = get_client()
    try:
        attempt = (
            client.table("test_attempts")
            .select("id, test_id, student_id, status, started_at")
            .eq("id", attempt_id)
            .maybe_single()
            .execute()
        )
    except Exception:
        logger.exception("failed to load attempt %s", attempt_id)
        return None

    row = getattr(attempt, "data", None)
    if not row:
        return None

    proctoring: dict | None = None
    try:
        result = (
            client.table("test_proctoring_settings")
            .select("*")
            .eq("test_id", row["test_id"])
            .maybe_single()
            .execute()
        )
        proctoring = getattr(result, "data", None)
    except Exception:
        # A missing settings row is survivable — the engine falls back to the
        # environment defaults. Failing the whole exam over it would not be.
        logger.warning("could not load proctoring settings for test %s", row["test_id"])

    return {"attempt": row, "settings": proctoring}


def record_event(
    attempt_id: str,
    kind: str,
    *,
    confidence: float | None = None,
    duration_seconds: float | None = None,
    severity: str | None = None,
    metadata: dict | None = None,
) -> dict | None:
    """Persist one completed violation event. Returns None on failure."""
    try:
        response = get_client().rpc(
            "proctoring_record_event",
            {
                "p_attempt_id": attempt_id,
                "p_kind": kind,
                "p_confidence": confidence,
                "p_duration_seconds": duration_seconds,
                "p_severity": severity,
                "p_metadata": metadata or {},
            },
        ).execute()
        return getattr(response, "data", None)
    except Exception:
        # A dropped event must not end the exam. It is logged so the gap is
        # visible when the report is reviewed.
        logger.exception("failed to record %s for attempt %s", kind, attempt_id)
        return None


def set_proctoring_active(attempt_id: str, active: bool) -> None:
    try:
        get_client().rpc(
            "proctoring_set_active", {"p_attempt_id": attempt_id, "p_active": active}
        ).execute()
    except Exception:
        logger.warning("could not set proctoring_active=%s on %s", active, attempt_id)


def attempt_snapshot(attempt_id: str) -> dict | None:
    """Everything the report generator is allowed to see, in one read."""
    try:
        response = get_client().rpc(
            "proctoring_attempt_snapshot", {"p_attempt_id": attempt_id}
        ).execute()
        return getattr(response, "data", None)
    except Exception:
        logger.exception("failed to snapshot attempt %s", attempt_id)
        return None


def save_report(
    attempt_id: str,
    *,
    risk_score: int,
    summary: str,
    body: str,
    source_data: dict,
    model: str | None,
    ai_generated: bool,
) -> dict | None:
    try:
        response = get_client().rpc(
            "proctoring_save_report",
            {
                "p_attempt_id": attempt_id,
                "p_risk_score": risk_score,
                "p_summary": summary,
                "p_body": body,
                "p_source_data": source_data,
                "p_model": model,
                "p_ai_generated": ai_generated,
            },
        ).execute()
        return getattr(response, "data", None)
    except Exception:
        logger.exception("failed to save report for attempt %s", attempt_id)
        return None
