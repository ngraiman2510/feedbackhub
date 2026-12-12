"""Per-IP rate limiting.

Usage (the endpoint must take `request: Request`, and the route decorator goes on top):

    @router.post("/login")
    @limiter.limit("10/minute")
    async def login(request: Request, ...) -> Token: ...

Tests can set `limiter.enabled = False`, or call `limiter.reset()` to clear the counters.
"""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.config import settings
from app.exceptions import error_response

limiter = Limiter(
    key_func=get_remote_address,
    enabled=settings.RATE_LIMIT_ENABLED,
    # Count per endpoint. The default counts per URL, which would give every form slug its own
    # allowance instead of one allowance per IP.
    key_style="endpoint",
)


async def _handle_rate_limit(_: Request, exc: Exception) -> JSONResponse:
    """Return 429 in the API's standard error shape."""
    assert isinstance(exc, RateLimitExceeded)
    headers = {"Retry-After": str(exc.limit.limit.get_expiry())} if exc.limit else None
    return error_response(
        429, "Too many requests. Please try again later.", "RATE_LIMITED", headers
    )


def register_rate_limiter(app: FastAPI) -> None:
    """Attach the limiter and its error handler to the app."""
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _handle_rate_limit)
