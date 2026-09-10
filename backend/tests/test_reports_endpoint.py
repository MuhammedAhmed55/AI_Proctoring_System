"""
Authorisation tests for the PDF endpoint.

These are the tests that matter most in this file: the endpoint serves a
document naming a student, their score and every detection recorded against
them, so the interesting question is not "does it render" (covered in
test_pdf_report.py) but "who is refused".

The database layer is stubbed. Nothing here reaches Supabase — the point is to
exercise the endpoint's own decisions, and a test that needed a live database
would not run at all.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.database import supabase_client
from app.main import app
from tests.test_pdf_report import REPORT, SNAPSHOT

ATTEMPT = "11111111-1111-1111-1111-111111111111"
TEACHER = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
OTHER_TEACHER = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
ADMIN = "cccccccc-cccc-cccc-cccc-cccccccccccc"
STUDENT = "dddddddd-dddd-dddd-dddd-dddddddddddd"

TOKENS = {
    "teacher-token": {"id": TEACHER, "email": "teacher@example.edu"},
    "other-token": {"id": OTHER_TEACHER, "email": "other@example.edu"},
    "admin-token": {"id": ADMIN, "email": "admin@example.edu"},
    "student-token": {"id": STUDENT, "email": "student@example.edu"},
}

ROLES = {
    TEACHER: "TEACHER",
    OTHER_TEACHER: "TEACHER",
    ADMIN: "ADMIN",
    STUDENT: "STUDENT",
}


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setattr(
        supabase_client, "verify_access_token", lambda token: TOKENS.get(token)
    )
    monkeypatch.setattr(supabase_client, "user_role", lambda uid: ROLES.get(uid))
    monkeypatch.setattr(
        supabase_client,
        "attempt_authorisation",
        lambda attempt_id: (
            {"student_id": STUDENT, "teacher_id": TEACHER, "status": "SUBMITTED"}
            if attempt_id == ATTEMPT
            else None
        ),
    )
    monkeypatch.setattr(
        supabase_client,
        "attempt_snapshot",
        lambda attempt_id: SNAPSHOT if attempt_id == ATTEMPT else None,
    )
    monkeypatch.setattr(supabase_client, "load_report", lambda attempt_id: REPORT)
    monkeypatch.setattr(supabase_client, "load_review", lambda attempt_id: None)
    monkeypatch.setattr(supabase_client, "profile_name", lambda uid: "Dr Sana Iqbal")
    return TestClient(app)


def get(client: TestClient, attempt: str, token: str | None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.get(f"/api/v1/reports/attempts/{attempt}/pdf", headers=headers)


def test_owning_teacher_gets_the_pdf(client: TestClient) -> None:
    response = get(client, ATTEMPT, "teacher-token")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF-")


def test_pdf_is_not_cacheable(client: TestClient) -> None:
    """It names a student and lists detections against them."""
    response = get(client, ATTEMPT, "teacher-token")
    assert "no-store" in response.headers["cache-control"]
    assert "attachment" in response.headers["content-disposition"]


def test_admin_may_read_any_attempt(client: TestClient) -> None:
    assert get(client, ATTEMPT, "admin-token").status_code == 200


def test_another_teacher_is_refused(client: TestClient) -> None:
    """
    404, not 403 — the same answer as an id that does not exist, so the
    endpoint cannot be used to discover which attempt ids are real.
    """
    response = get(client, ATTEMPT, "other-token")
    assert response.status_code == 404
    assert response.json()["detail"] == "Attempt not found."


def test_unknown_attempt_is_a_404(client: TestClient) -> None:
    response = get(client, "99999999-9999-9999-9999-999999999999", "teacher-token")
    assert response.status_code == 404
    assert response.json()["detail"] == "Attempt not found."


def test_a_student_cannot_read_a_report(client: TestClient) -> None:
    """Including their own: a proctoring report is staff material."""
    assert get(client, ATTEMPT, "student-token").status_code == 403


def test_missing_token_is_refused(client: TestClient) -> None:
    assert get(client, ATTEMPT, None).status_code == 401


def test_garbage_token_is_refused(client: TestClient) -> None:
    assert get(client, ATTEMPT, "not-a-real-token").status_code == 401


def test_health_stays_open(client: TestClient) -> None:
    """No token, and never rate limited — orchestrators poll it."""
    assert client.get("/api/v1/health").status_code == 200
