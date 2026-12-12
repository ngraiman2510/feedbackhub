"""Request and response bodies for the auth endpoints."""

import unicodedata
from datetime import datetime
from typing import Annotated, Literal, TypeAlias

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr
from pydantic_core import PydanticCustomError

from app.auth.passwords import MAX_PASSWORD_BYTES, MIN_PASSWORD_CHARS

MAX_NAME_CHARS = 100


def _check_password(value: str) -> str:
    """Enforce the length limits. Spaces are kept, because they are part of the password."""
    if len(value) < MIN_PASSWORD_CHARS:
        raise PydanticCustomError(
            "password_too_short",
            "Password must be at least {min_chars} characters",
            {"min_chars": MIN_PASSWORD_CHARS},
        )
    if len(value.encode()) > MAX_PASSWORD_BYTES:
        raise PydanticCustomError(
            "password_too_long",
            "Password must be at most {max_bytes} bytes",
            {"max_bytes": MAX_PASSWORD_BYTES},
        )
    return value


def _clean_name(value: str | None) -> str | None:
    """Trim the name and treat a blank one as missing."""
    name = value.strip() if value else ""
    if not name:
        return None
    if len(name) > MAX_NAME_CHARS:
        raise PydanticCustomError(
            "name_too_long",
            "Name must be at most {max_chars} characters",
            {"max_chars": MAX_NAME_CHARS},
        )
    # Includes the null character, which Postgres can't store.
    if any(unicodedata.category(char) == "Cc" for char in name):
        raise PydanticCustomError("name_invalid", "Name contains invalid characters")
    return name


Email: TypeAlias = Annotated[EmailStr, AfterValidator(str.lower)]
NewPassword: TypeAlias = Annotated[str, AfterValidator(_check_password)]
FullName: TypeAlias = Annotated[str | None, AfterValidator(_clean_name)]


class RegisterRequest(BaseModel):
    """A new account."""

    email: Email
    password: NewPassword
    full_name: FullName = None


class RefreshRequest(BaseModel):
    """The refresh token to exchange for a new pair."""

    refresh_token: str


class LogoutRequest(BaseModel):
    """The refresh token to revoke, if the client still has it."""

    refresh_token: str | None = None


class ProfileUpdate(BaseModel):
    """Profile changes. Omitted fields stay unchanged, and null clears the name."""

    full_name: FullName = None


class ForgotPasswordRequest(BaseModel):
    """The address to send a reset link to."""

    email: Email


class ResetPasswordRequest(BaseModel):
    """The token from a reset link and the new password."""

    token: str
    password: NewPassword


class UserResponse(BaseModel):
    """An account, without its password hash."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str | None
    is_active: bool
    is_verified: bool
    oauth_provider: str | None
    created_at: datetime


class TokenResponse(BaseModel):
    """A new access and refresh token pair."""

    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"


class MessageResponse(BaseModel):
    """A message to show the user."""

    message: str


class AuthorizationUrlResponse(BaseModel):
    """The Google page to send the browser to."""

    authorization_url: str
