from fastapi import APIRouter

from app.api.v1.endpoints import health, reports

api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(reports.router, tags=["reports"])

# The proctoring WebSocket is mounted at the application root rather than here,
# so its URL stays short and stable: ws://host/ws/proctoring/{attempt_id}.
# See app/main.py.
