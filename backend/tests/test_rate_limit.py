"""
Tests for the fixed-window limiter.

Time is injected rather than slept on: a test that sleeps for a window is slow
and flaky, and the limiter's contract is "requests per window", not "requests
per wall clock".
"""

from __future__ import annotations

from app.core.rate_limit import FixedWindowLimiter


def test_allows_up_to_the_limit() -> None:
    limiter = FixedWindowLimiter(limit=3, window_seconds=60)
    assert [limiter.check("a", now=0)[0] for _ in range(3)] == [True, True, True]


def test_refuses_past_the_limit() -> None:
    limiter = FixedWindowLimiter(limit=2, window_seconds=60)
    limiter.check("a", now=0)
    limiter.check("a", now=1)
    allowed, retry_after = limiter.check("a", now=2)
    assert allowed is False
    # Counted from the start of the window, not from now.
    assert 57 <= retry_after <= 60


def test_window_resets() -> None:
    limiter = FixedWindowLimiter(limit=1, window_seconds=10)
    assert limiter.check("a", now=0)[0] is True
    assert limiter.check("a", now=5)[0] is False
    assert limiter.check("a", now=10)[0] is True


def test_clients_are_counted_separately() -> None:
    """One noisy caller must not lock everyone else out."""
    limiter = FixedWindowLimiter(limit=1, window_seconds=60)
    assert limiter.check("a", now=0)[0] is True
    assert limiter.check("a", now=0)[0] is False
    assert limiter.check("b", now=0)[0] is True


def test_reset_clears_state() -> None:
    limiter = FixedWindowLimiter(limit=1, window_seconds=60)
    limiter.check("a", now=0)
    limiter.reset()
    assert limiter.check("a", now=0)[0] is True


def test_health_is_exempt() -> None:
    """
    A throttled liveness probe reads as a dead service, so health must never be
    limited. Asserted against the middleware's own list rather than a live
    request, so the guarantee is checked even without a running app.
    """
    from app.core.rate_limit import RateLimitMiddleware

    assert "/api/v1/health" in RateLimitMiddleware.EXEMPT_PATHS
