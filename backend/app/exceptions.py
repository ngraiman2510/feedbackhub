"""Application errors and the handlers that turn them into `{"detail", "code"}` responses."""

import logging
from collections.abc import Mapping
from http import HTTPStatus

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)


class AppException(Exception):
    """Base class for errors that map to an HTTP response."""

    def __init__(
        self,
        message: str,
        code: str = "INTERNAL_ERROR",
        status_code: int = 500,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.headers = headers


class NotFoundError(AppException):
    """The resource is missing or belongs to someone else. Pass its name, e.g. "Project"."""

    def __init__(self, resource: str = "Resource") -> None:
        super().__init__(f"{resource} not found", "NOT_FOUND", 404)


class ConflictError(AppException):
    """The request conflicts with existing data."""

    def __init__(self, message: str, code: str = "CONFLICT") -> None:
        super().__init__(message, code, 409)


class BadRequestError(AppException):
    """The request is well formed but not acceptable."""

    def __init__(self, message: str, code: str = "BAD_REQUEST") -> None:
        super().__init__(message, code, 400)


class UnauthorizedError(AppException):
    """Authentication is missing or invalid."""

    def __init__(
        self, message: str = "Could not validate credentials", code: str = "UNAUTHORIZED"
    ) -> None:
        super().__init__(message, code, 401, {"WWW-Authenticate": "Bearer"})


class ServiceUnavailableError(AppException):
    """An external service is not configured or not reachable."""

    def __init__(self, message: str, code: str = "SERVICE_UNAVAILABLE") -> None:
        super().__init__(message, code, 503)


def error_response(
    status_code: int, detail: str, code: str, headers: Mapping[str, str] | None = None
) -> JSONResponse:
    """Build an error response in the API's standard shape."""
    return JSONResponse({"detail": detail, "code": code}, status_code, headers)


async def _handle_app_exception(_: Request, exc: Exception) -> JSONResponse:
    """Handle AppException and its subclasses."""
    assert isinstance(exc, AppException)
    return error_response(exc.status_code, exc.message, exc.code, exc.headers)


async def _handle_http_exception(_: Request, exc: Exception) -> JSONResponse:
    """Handle errors raised by FastAPI itself, such as unknown routes and missing tokens."""
    assert isinstance(exc, StarletteHTTPException)
    try:
        code = HTTPStatus(exc.status_code).name
    except ValueError:
        code = "HTTP_ERROR"
    return error_response(exc.status_code, str(exc.detail), code, exc.headers)


async def _handle_validation_error(_: Request, exc: Exception) -> JSONResponse:
    """Return FastAPI's usual 422 body without repeating the rejected input.

    The input can hold a password, or text that cannot be encoded as JSON.
    """
    assert isinstance(exc, RequestValidationError)
    errors = [
        {key: value for key, value in error.items() if key != "input"} for error in exc.errors()
    ]
    return JSONResponse({"detail": jsonable_encoder(errors)}, 422)


async def _handle_invalid_text(_: Request, exc: Exception) -> JSONResponse:
    """Reject text that UTF-8 cannot represent, such as half of an emoji, wherever it turns up."""
    logger.warning("Rejected a request with invalid text")
    return error_response(400, "Text contains characters that can't be used", "INVALID_TEXT")


async def _handle_unexpected(_: Request, __: Exception) -> JSONResponse:
    """Hide details of unexpected errors. The server still logs the traceback."""
    return error_response(500, "Internal server error", "INTERNAL_ERROR")


def register_exception_handlers(app: FastAPI) -> None:
    """Attach the handlers. Validation errors keep FastAPI's 422 format, minus the input."""
    app.add_exception_handler(AppException, _handle_app_exception)
    app.add_exception_handler(StarletteHTTPException, _handle_http_exception)
    app.add_exception_handler(RequestValidationError, _handle_validation_error)
    app.add_exception_handler(UnicodeEncodeError, _handle_invalid_text)
    app.add_exception_handler(Exception, _handle_unexpected)
