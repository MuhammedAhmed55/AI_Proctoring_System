"""
A fixed-window rate limiter for the HTTP surface.

Deliberately small. The expensive endpoints here are report generation (a
language-model round trip) and PDF rendering, both of which are called by the
Next.js server rather than by browsers — so the realistic threat is a loop or a
retry storm, not a distributed flood. A per-client counter held in this process
stops that at negligible cost.

What it is NOT: protection against a distributed attacker. Multiple workers each
keep their own counter, so the effective limit scales with worker count. Put a
real limiter (nginx, Cloudflare, an API gateway) in front for that; this exists
so a single misbehaving caller cannot exhaust the Gemini quota or peg the CPU
before that layer is in place.

The WebSocket is not covered. Its frame rate is already bounded by the pipeline
itself, which drops frames arriving faster than PROCTORING_FPS.
"""

from __future__ import annotations

import time
from collections import defaultdict
from threading import Lock

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.logging import get_logger

logger = get_logger(__name__)


class FixedWindowLimiter:
    """
    Counts requests per key per window.

    Fixed-window rather than a sliding log because the memory cost is one
    integer per client instead of one timestamp per request, and the burst it
    permits at a window boundary (up to 2x the limit) is irrelevant at these
    volumes.
    """

    def __init__(self, limit: int, window_seconds: float) -> None:
        self.limit = limit
        self.window = window_seconds
        self._counts: dict[str, list] = defaultdict(lambda: [0.0, 0])
        self._lock = Lock()

    def check(self, key: str, now: float | None = None) -> tuple[bool, float]:
        """
        Returns (allowed, seconds_until_reset).

        Locked because Starlette runs handlers across a thread pool and two
        requests can land on the same key concurrently.
        """
        now = time.monotonic() if now is None else now
        with self._lock:
            entry = self._counts[key]
            started, count = entry[0], int(entry[1])

            if now - started >= self.window:
                # A new window. Reset rather than decay: simpler, and the
                # boundary burst is acceptable here.
                entry[0], entry[1] = now, 1
                return True, self.window

            retry_after = self.window - (now - started)
            if count >= self.limit:
                return False, retry_after

            entry[1] = count + 1
            return True, retry_after

    def reset(self) -> None:
        """Used by tests. Never called in normal operation."""
        with self._lock:
            self._counts.clear()


def client_key(request: Request) -> str:
    """
    Who is being limited.

    The peer address, not a forwarded header: X-Forwarded-For is trivially
    spoofed unless a trusted proxy sets it, and trusting it here would let a
    caller bypass the limit by varying one header. Behind a real proxy this
    collapses to one key — which is fine, because that proxy should be doing
    the limiting anyway.
    """
    return request.client.host if request.client else "unknown"


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Applies the limiter to every HTTP request, with health exempt."""

    # Health is polled by orchestrators and must never be throttled — a
    # rate-limited liveness probe reads as a dead service.
    EXEMPT_PATHS = frozenset({"/api/v1/health", "/health", "/docs", "/openapi.json"})

    def __init__(self, app, limiter: FixedWindowLimiter) -> None:
        super().__init__(app)
        self.limiter = limiter

    async def dispatch(self, request: Request, call_next) -> Response:
        if request.url.path in self.EXEMPT_PATHS:
            return await call_next(request)

        allowed, retry_after = self.limiter.check(client_key(request))
        if not allowed:
            logger.warning(
                "rate limit exceeded for %s on %s", client_key(request), request.url.path
            )
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please slow down."},
                headers={"Retry-After": str(max(1, int(retry_after)))},
            )

        return await call_next(request)
