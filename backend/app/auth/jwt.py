"""Signed access and refresh tokens, and the hash used to store tokens."""

import hashlib
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, Literal, TypeAlias

import jwt

from app.config import settings

TokenType: TypeAlias = Literal["access", "refresh"]


def _create_token(user_id: int, token_type: TokenType, expires_at: datetime) -> str:
    """Sign a token. The random `jti` makes tokens issued in the same second differ."""
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "type": token_type,
        "jti": uuid.uuid4().hex,
        "iat": datetime.now(UTC),
        "exp": expires_at,
    }
    return jwt.encode(payload, settings.SECRET_KEY.get_secret_value(), algorithm=settings.ALGORITHM)


def create_access_token(user_id: int) -> str:
    """Create a short-lived token for calling the API."""
    lifetime = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    return _create_token(user_id, "access", datetime.now(UTC) + lifetime)


def create_refresh_token(user_id: int) -> tuple[str, datetime]:
    """Create a refresh token. Returns it with its expiry, which is stored with its hash."""
    expires_at = datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    return _create_token(user_id, "refresh", expires_at), expires_at


def decode_user_id(token: str, expected_type: TokenType) -> int | None:
    """Return the user id from a valid token of the expected type, otherwise None."""
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY.get_secret_value(),
            # Never taken from the token itself, which an attacker controls.
            algorithms=[settings.ALGORITHM],
            options={"require": ["exp", "sub", "type"]},
        )
        if payload["type"] != expected_type:
            return None
        return int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError):
        return None


def hash_token(token: str) -> str:
    """Return the SHA-256 hex digest under which a token is stored.

    A fast hash is enough because the tokens are long and random, unlike passwords.
    """
    return hashlib.sha256(token.encode()).hexdigest()
