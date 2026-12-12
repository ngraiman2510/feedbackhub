"""Authentication endpoints, under /auth."""

import secrets
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from fastapi.security import OAuth2PasswordRequestForm

from app.auth import google
from app.config import settings
from app.dependencies import CurrentUser, DbSession
from app.exceptions import AppException
from app.models import User
from app.rate_limit import limiter
from app.schemas.auth import (
    AuthorizationUrlResponse,
    ForgotPasswordRequest,
    LogoutRequest,
    MessageResponse,
    ProfileUpdate,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserResponse,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])

STATE_COOKIE = "oauth_state"
STATE_COOKIE_SECONDS = 600


def _set_state_cookie(request: Request, response: Response, state: str) -> None:
    """Store the OAuth state in the browser, or delete it if the state is empty."""
    response.set_cookie(
        STATE_COOKIE,
        state,
        max_age=STATE_COOKIE_SECONDS if state else 0,
        # Sent only to /auth/google and the callback below it.
        path=request.app.url_path_for("google_login"),
        httponly=True,
        samesite="lax",
        secure=settings.FRONTEND_URL.startswith("https://"),
    )


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
async def register(request: Request, data: RegisterRequest, db: DbSession) -> User:
    """Create an account with an email and password."""
    return await run_in_threadpool(auth_service.register, db, data)


@router.post("/login")
@limiter.limit("10/minute")
async def login(
    request: Request, form: Annotated[OAuth2PasswordRequestForm, Depends()], db: DbSession
) -> TokenResponse:
    """Exchange an email (sent as `username`) and password for tokens."""
    return await run_in_threadpool(auth_service.login, db, form.username, form.password)


@router.post("/refresh")
@limiter.limit("10/minute")
async def refresh(request: Request, data: RefreshRequest, db: DbSession) -> TokenResponse:
    """Exchange a refresh token for a new pair. The old one stops working."""
    return await run_in_threadpool(auth_service.refresh, db, data.refresh_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(user: CurrentUser, db: DbSession, data: LogoutRequest | None = None) -> None:
    """Revoke the refresh token, if it belongs to the current user."""
    await run_in_threadpool(auth_service.logout, db, user.id, data.refresh_token if data else None)


@router.get("/me", response_model=UserResponse)
async def get_me(user: CurrentUser) -> User:
    """Return the current user."""
    return user


@router.put("/me", response_model=UserResponse)
async def update_me(data: ProfileUpdate, user: CurrentUser, db: DbSession) -> User:
    """Update the current user's profile."""
    return await run_in_threadpool(auth_service.update_profile, db, user, data)


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("5/hour")
async def forgot_password(
    request: Request, data: ForgotPasswordRequest, background_tasks: BackgroundTasks
) -> MessageResponse:
    """Email a reset link. The response is the same whether or not the account exists."""
    background_tasks.add_task(auth_service.send_password_reset, data.email)
    return MessageResponse(
        message="If an account exists for that email, we've sent a link to reset the password."
    )


@router.post("/reset-password", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("10/minute")
async def reset_password(request: Request, data: ResetPasswordRequest, db: DbSession) -> None:
    """Set a new password with the token from a reset link. Ends all sessions."""
    await run_in_threadpool(auth_service.reset_password, db, data.token, data.password)


@router.get("/google")
async def google_login(request: Request, response: Response) -> AuthorizationUrlResponse:
    """Return the Google sign-in page and remember the state in a cookie."""
    google.require_configured()
    state = secrets.token_urlsafe(32)
    _set_state_cookie(request, response, state)
    return AuthorizationUrlResponse(authorization_url=google.build_authorization_url(state))


@router.get("/google/callback")
async def google_callback(
    request: Request,
    response: Response,
    db: DbSession,
    code: str | None = None,
    state: str | None = None,
    oauth_state: Annotated[str | None, Cookie()] = None,
) -> TokenResponse:
    """Finish a Google sign-in and return tokens. The state cookie works once."""
    # The server writes its access log after this, and must not record the code.
    request.scope["query_string"] = b""
    _set_state_cookie(request, response, "")
    try:
        google.require_configured()
        if not code or not google.state_matches(state, oauth_state):
            raise google.oauth_failed()
        profile = await google.fetch_profile(code)
        return await run_in_threadpool(auth_service.login_with_google, db, profile)
    except AppException as exc:
        # Error responses are built separately, so pass the cookie deletion on to them.
        exc.headers = {**(exc.headers or {}), "set-cookie": response.headers["set-cookie"]}
        raise
