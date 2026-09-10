"""
The proctoring WebSocket.

Authorisation happens once, at connect, before any session state exists:

    token -> Supabase user -> attempt row -> student_id must match

A student cannot attach to another student's attempt by changing the id in the
URL, because the attempt's own student_id is what is compared. Nothing the
client sends afterwards can change who the socket belongs to.

The client sends frames and nothing else. It never reports violations — the
pipeline is the source of truth, so a modified frontend can at most withhold
frames, which is itself visible as an absent face.
"""

from __future__ import annotations

import asyncio
import json
import time

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status

from app.core.config import settings
from app.core.logging import get_logger
from app.database import supabase_client
from app.database.supabase_client import SupabaseUnavailable
from app.proctoring.opencv_processor import FrameDecodeError
from app.proctoring.pipeline import ProctoringPipeline

logger = get_logger(__name__)
router = APIRouter()

# Close codes. 1008 is "policy violation" — the right signal for an
# authorisation failure, and distinguishable by the client from a network drop
# so it can stop retrying.
_POLICY_VIOLATION = status.WS_1008_POLICY_VIOLATION
_INTERNAL_ERROR = status.WS_1011_INTERNAL_ERROR


@router.websocket("/ws/proctoring/{attempt_id}")
async def proctoring_socket(websocket: WebSocket, attempt_id: str) -> None:
    await websocket.accept()

    pipeline: ProctoringPipeline | None = None
    try:
        # --- authorise ------------------------------------------------
        # The token arrives in the first message rather than the query string:
        # URLs end up in server logs and browser history, access tokens should
        # not.
        try:
            hello = await asyncio.wait_for(websocket.receive_json(), timeout=10.0)
        except (asyncio.TimeoutError, Exception):
            await _close(websocket, _POLICY_VIOLATION, "no authentication message")
            return

        token = str(hello.get("token") or "") if isinstance(hello, dict) else ""
        if not token:
            await _close(websocket, _POLICY_VIOLATION, "missing token")
            return

        try:
            user = await asyncio.to_thread(supabase_client.verify_access_token, token)
        except SupabaseUnavailable as exc:
            logger.error("proctoring unavailable: %s", exc)
            await _close(websocket, _INTERNAL_ERROR, "proctoring is not configured")
            return

        if user is None:
            await _close(websocket, _POLICY_VIOLATION, "invalid token")
            return

        context = await asyncio.to_thread(supabase_client.load_attempt_context, attempt_id)
        if context is None:
            # Same answer for "does not exist" and "not yours", so probing ids
            # reveals nothing.
            await _close(websocket, _POLICY_VIOLATION, "attempt not found")
            return

        attempt = context["attempt"]
        if str(attempt.get("student_id")) != user["id"]:
            logger.warning(
                "user %s tried to attach to attempt %s owned by %s",
                user["id"],
                attempt_id,
                attempt.get("student_id"),
            )
            await _close(websocket, _POLICY_VIOLATION, "attempt not found")
            return

        if attempt.get("status") != "IN_PROGRESS":
            await _close(websocket, _POLICY_VIOLATION, "attempt is not in progress")
            return

        # --- run ------------------------------------------------------
        pipeline = ProctoringPipeline(attempt_id, context.get("settings"))
        await asyncio.to_thread(supabase_client.set_proctoring_active, attempt_id, True)

        await websocket.send_json(
            {
                "type": "ready",
                "data": {
                    "attempt_id": attempt_id,
                    "fps": settings.PROCTORING_FPS,
                    "detectors": pipeline.detector_status,
                },
            }
        )

        # Server-side rate limit. The client is asked to sample at
        # PROCTORING_FPS; this makes a client that ignores that harmless.
        min_interval = 1.0 / max(1, settings.PROCTORING_FPS * 2)
        last_processed = 0.0

        while True:
            message = await websocket.receive()

            if message.get("type") == "websocket.disconnect":
                break

            payload = message.get("bytes")
            if payload is None:
                await _handle_control(websocket, pipeline, message.get("text"))
                continue

            now = time.monotonic()
            if now - last_processed < min_interval:
                continue
            last_processed = now

            try:
                result, events = await pipeline.process_frame(payload)
            except FrameDecodeError as exc:
                logger.debug("bad frame on attempt %s: %s", attempt_id, exc)
                await websocket.send_json(
                    {"type": "error", "data": {"message": "frame could not be read"}}
                )
                continue
            except Exception:
                # One frame failing must never end the exam.
                logger.exception("frame processing failed for attempt %s", attempt_id)
                await websocket.send_json(
                    {"type": "error", "data": {"message": "analysis temporarily unavailable"}}
                )
                continue

            await websocket.send_json({"type": "analysis", "data": result.to_dict()})
            for event in events:
                await websocket.send_json({"type": "violation", "data": event})

    except WebSocketDisconnect:
        logger.info("proctoring socket closed for attempt %s", attempt_id)
    except Exception:
        logger.exception("unexpected proctoring socket failure for %s", attempt_id)
    finally:
        if pipeline is not None:
            try:
                # Close anything still open so a mid-condition disconnect does
                # not lose the event.
                await pipeline.finalise()
            except Exception:
                logger.exception("finalise failed for attempt %s", attempt_id)
            await asyncio.to_thread(
                supabase_client.set_proctoring_active, attempt_id, False
            )


async def _handle_control(
    websocket: WebSocket, pipeline: ProctoringPipeline, text: str | None
) -> None:
    """
    Handle a text message from the client.

    The client's vocabulary is deliberately tiny: keepalives and calibration.
    It still has no way to report a violation, suppress one, or influence a
    threshold - the pipeline is the sole source of truth for what happened, and
    a modified frontend can at most withhold frames, which is itself visible as
    an absent face.
    """
    if not text:
        return

    if text == "ping":
        await websocket.send_json({"type": "pong"})
        return

    try:
        command = json.loads(text)
    except (ValueError, TypeError):
        return
    if not isinstance(command, dict):
        return

    action = command.get("type")

    if action == "calibrate_start":
        accepted = pipeline.begin_calibration()
        await websocket.send_json(
            {
                "type": "calibration",
                "data": {
                    "state": pipeline.calibration_state.value,
                    "accepted": accepted,
                    "samples": 0,
                },
            }
        )
        return

    if action == "calibrate_stop":
        state = pipeline.end_calibration()
        await websocket.send_json(
            {"type": "calibration", "data": {"state": state.value, "accepted": True}}
        )
        return

    # Anything else is ignored rather than trusted.


async def _close(websocket: WebSocket, code: int, reason: str) -> None:
    """Tell the client why, then close. Students never see a stack trace."""
    try:
        await websocket.send_json({"type": "error", "data": {"message": reason}})
        await websocket.close(code=code, reason=reason)
    except Exception:
        logger.debug("could not close socket cleanly", exc_info=True)
