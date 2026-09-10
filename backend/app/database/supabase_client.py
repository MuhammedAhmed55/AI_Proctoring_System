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


def attempt_authorisation(attempt_id: str) -> dict | None:
    """
    Who owns this attempt, for the report endpoints.

    Returns {"student_id", "teacher_id", "status"} or None. The caller compares
    teacher_id against the authenticated user — the same shape of check the
    WebSocket makes against student_id. Resolved through the service-role
    client, so it is a fact about the row rather than something the caller's
    own visibility could influence.
    """
    client = get_client()
    try:
        response = (
            client.table("test_attempts")
            .select("id, student_id, status, tests!inner(teacher_id)")
            .eq("id", attempt_id)
            .maybe_single()
            .execute()
        )
    except Exception:
        logger.exception("failed to resolve ownership of attempt %s", attempt_id)
        return None

    row = getattr(response, "data", None)
    if not row:
        return None

    test = row.get("tests") or {}
    # PostgREST returns an object for a to-one embed, but a list when it cannot
    # prove the relationship is to-one. Accept both rather than depending on it.
    if isinstance(test, list):
        test = test[0] if test else {}

    return {
        "student_id": str(row.get("student_id")),
        "teacher_id": str(test.get("teacher_id")) if test.get("teacher_id") else None,
        "status": row.get("status"),
    }


def user_role(user_id: str) -> str | None:
    """The caller's role, so an admin can be allowed where a teacher is."""
    try:
        response = (
            get_client()
            .table("profiles")
            .select("role, status")
            .eq("id", user_id)
            .maybe_single()
            .execute()
        )
    except Exception:
        logger.exception("failed to read role for %s", user_id)
        return None

    row = getattr(response, "data", None)
    if not row or row.get("status") != "APPROVED":
        return None
    return row.get("role")


def load_report(attempt_id: str) -> dict | None:
    """The stored proctoring report, or None if one was never generated."""
    try:
        response = (
            get_client()
            .table("proctoring_reports")
            .select("attempt_id, risk_score, summary, body, ai_generated, model, generated_at")
            .eq("attempt_id", attempt_id)
            .maybe_single()
            .execute()
        )
        return getattr(response, "data", None)
    except Exception:
        logger.exception("failed to load report for attempt %s", attempt_id)
        return None


def load_review(attempt_id: str) -> dict | None:
    """The teacher's decision, if one has been recorded (migration 024)."""
    try:
        response = (
            get_client()
            .table("attempt_reviews")
            .select("decision, comments, decided_at, reviewed_by")
            .eq("attempt_id", attempt_id)
            .maybe_single()
            .execute()
        )
        return getattr(response, "data", None)
    except Exception:
        # A missing attempt_reviews table (migration 024 not yet applied) must
        # not stop a PDF being produced — the decision section simply says no
        # decision has been recorded.
        logger.warning("could not load review for attempt %s", attempt_id)
        return None


def profile_name(user_id: str) -> str | None:
    """A display name for attribution on the PDF. Falls back to the email."""
    try:
        response = (
            get_client()
            .table("profiles")
            .select("full_name, email")
            .eq("id", user_id)
            .maybe_single()
            .execute()
        )
    except Exception:
        logger.warning("could not read profile %s", user_id)
        return None

    row = getattr(response, "data", None)
    if not row:
        return None
    return row.get("full_name") or row.get("email")

# ---------------------------------------------------------------------
# Evidence
# ---------------------------------------------------------------------
# Uploads use the service-role key, which is the only credential in the system
# that can write to the evidence bucket. Reads deliberately do NOT happen here:
# the teacher UI creates a signed URL under the teacher's own session, so the
# storage policies decide who may look at an image rather than this process
# handing one out.


def upload_evidence(path: str, payload: bytes) -> bool:
    """
    Store one evidence image. Returns False rather than raising.

    An upload failure must never interrupt an exam, so every caller treats
    False as "this violation has no picture" and carries on.
    """
    try:
        client = get_client()
    except SupabaseUnavailable:
        logger.warning("evidence upload skipped: storage is not configured")
        return False

    try:
        client.storage.from_(settings.EVIDENCE_BUCKET).upload(
            path=path,
            file=payload,
            file_options={
                "content-type": "image/jpeg",
                # Evidence is written once and never revised. An upsert would
                # let a later frame silently overwrite the image a decision was
                # based on.
                "upsert": "false",
                "cache-control": "3600",
            },
        )
        return True
    except Exception:
        logger.exception("failed to upload evidence to %s", path)
        return False


def record_evidence(attempt_id: str, event_id: str, rows: list[dict]) -> int:
    """
    Write the metadata for images already uploaded for one event.

    Returns the number of rows written. The RPC re-derives the attempt from the
    event, so a row cannot be attached to an event belonging to a different
    attempt even if this process asked it to.
    """
    if not rows:
        return 0
    try:
        response = get_client().rpc(
            "proctoring_record_evidence",
            {
                "p_attempt_id": attempt_id,
                "p_event_id": event_id,
                "p_items": rows,
            },
        ).execute()
        data = getattr(response, "data", None)
        return int(data) if isinstance(data, int) else len(rows)
    except Exception:
        logger.exception("failed to record evidence for event %s", event_id)
        return 0


def delete_evidence_objects(paths: list[str]) -> None:
    """Remove images whose metadata could not be written, so none are orphaned."""
    if not paths:
        return
    try:
        get_client().storage.from_(settings.EVIDENCE_BUCKET).remove(paths)
    except Exception:
        logger.warning("could not clean up %d orphaned evidence objects", len(paths))
