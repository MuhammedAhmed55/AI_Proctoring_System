from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.endpoints import proctoring
from app.api.v1.router import api_router
from app.core.config import settings
from app.core.logging import configure_logging, get_logger
from app.core.rate_limit import FixedWindowLimiter, RateLimitMiddleware

configure_logging()
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """
    Say plainly at boot what is and is not available.

    Every detector reports itself unavailable rather than returning empty
    results when it cannot load, so this log is how an operator finds out
    before a student does.
    """
    from app.ai import gemini_client
    from app.proctoring.face_detector import FaceDetector
    from app.proctoring.object_detector import ObjectDetector

    face = FaceDetector()
    logger.info("face analysis:    %s", "ready" if face.available else "UNAVAILABLE")
    face.close()

    logger.info(
        "object detection: %s",
        "ready" if ObjectDetector.shared().available else "UNAVAILABLE",
    )
    logger.info(
        "supabase:         %s",
        "configured" if settings.supabase_configured else "NOT CONFIGURED",
    )
    logger.info(
        "gemini:           %s",
        "configured" if gemini_client.is_available() else "not configured (reports fall back)",
    )

    yield


app = FastAPI(title=settings.PROJECT_NAME, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Added after CORS so a rejected request still carries CORS headers and the
# browser reports 429 rather than an opaque network error. Disable with
# RATE_LIMIT_ENABLED=false when a load balancer already limits upstream.
if settings.RATE_LIMIT_ENABLED:
    app.add_middleware(
        RateLimitMiddleware,
        limiter=FixedWindowLimiter(
            settings.RATE_LIMIT_REQUESTS, settings.RATE_LIMIT_WINDOW_SECONDS
        ),
    )

app.include_router(api_router, prefix=settings.API_V1_PREFIX)
app.include_router(proctoring.router, tags=["proctoring"])
