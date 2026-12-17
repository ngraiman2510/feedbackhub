"""FastAPI application. Every router is already registered here."""

import logging
import threading
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from starlette.middleware.base import RequestResponseEndpoint

from app.config import settings
from app.exceptions import error_response, register_exception_handlers
from app.logging_config import setup_logging
from app.rate_limit import register_rate_limiter
from app.routers import (
    analytics,
    auth,
    feedback,
    forms,
    projects,
    public_forms,
    public_projects,
    reviews,
    sentiment,
)
from app.services import sentiment_service

setup_logging()
logger = logging.getLogger(__name__)

API_PREFIX = "/api/v1"


class HealthResponse(BaseModel):
    """Body of the health check."""

    status: str


def _recover_sentiment() -> None:
    """Resume pending sentiment analyses. A failure must never affect the app."""
    try:
        sentiment_service.recover_pending()
    except Exception as exc:
        # Database errors can contain customer text, so log only the type.
        logger.error("Sentiment recovery failed: %s", type(exc).__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Start sentiment recovery in the background, then serve requests."""
    # A daemon thread delays neither startup nor shutdown. Unfinished rows stay pending and
    # are picked up at the next start.
    threading.Thread(target=_recover_sentiment, name="sentiment-recovery", daemon=True).start()
    yield


app = FastAPI(title=settings.APP_NAME, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # Lets the browser read the file name of QR code downloads.
    expose_headers=["Content-Disposition"],
)
register_exception_handlers(app)
register_rate_limiter(app)

MAX_BODY_BYTES = 1_000_000


@app.middleware("http")
async def limit_body_size(request: Request, call_next: RequestResponseEndpoint) -> Response:
    """Reject bodies over 1 MB before they are read. A proxy in front should also limit size."""
    length = request.headers.get("content-length")
    if length is not None and (not length.isdigit() or int(length) > MAX_BODY_BYTES):
        return error_response(413, "Request body is too large", "PAYLOAD_TOO_LARGE")
    return await call_next(request)


for module in (
    auth,
    projects,
    public_projects,
    forms,
    public_forms,
    feedback,
    reviews,
    sentiment,
    analytics,
):
    app.include_router(module.router, prefix=API_PREFIX)
app.include_router(analytics.overview_router, prefix=API_PREFIX)


@app.get("/health", tags=["health"])
async def health() -> HealthResponse:
    """Report that the process is running."""
    return HealthResponse(status="healthy")
