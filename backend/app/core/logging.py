import logging
import sys

from app.core.config import settings

_CONFIGURED = False


def configure_logging() -> None:
    """
    Plain stdlib logging to stdout.

    Deliberately minimal: a proctoring failure must be diagnosable from the
    server log, but nothing here should ever reach a student. Handlers in the
    pipeline log the detail and return a generic message over the socket.
    """
    global _CONFIGURED
    if _CONFIGURED:
        return

    level = logging.DEBUG if settings.ENVIRONMENT == "development" else logging.INFO
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(
        logging.Formatter("%(asctime)s %(levelname)-8s %(name)s: %(message)s")
    )

    root = logging.getLogger()
    root.setLevel(level)
    root.handlers = [handler]

    # These are chatty at DEBUG and drown out the pipeline's own output.
    # matplotlib and PIL are pulled in by mediapipe and are extremely chatty
    # at DEBUG; they would bury the pipeline's own output.
    for noisy in ("httpx", "httpcore", "hpack", "urllib3", "matplotlib", "PIL"):
        logging.getLogger(noisy).setLevel(logging.WARNING)

    _CONFIGURED = True


def get_logger(name: str) -> logging.Logger:
    configure_logging()
    return logging.getLogger(name)
