"""Google OAuth: the authorization URL and exchanging a code for the user's profile."""

import logging
import secrets
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlencode

import httpx

from app.config import settings
from app.exceptions import BadRequestError, ServiceUnavailableError

logger = logging.getLogger(__name__)

AUTHORIZATION_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
TIMEOUT_SECONDS = 10.0


@dataclass(frozen=True)
class GoogleProfile:
    """The parts of a Google account used here. The email is verified by Google."""

    email: str
    full_name: str | None


def oauth_failed() -> BadRequestError:
    """Build the one error used for every failed Google sign-in."""
    return BadRequestError("Google sign-in failed. Please try again.", "OAUTH_FAILED")


def require_configured() -> None:
    """Raise ServiceUnavailableError if Google credentials are missing."""
    if not settings.google_configured:
        raise ServiceUnavailableError("Google sign-in is not available.", "GOOGLE_NOT_CONFIGURED")


def _redirect_uri() -> str:
    """Return the frontend page that Google sends the user back to."""
    return f"{settings.FRONTEND_URL}/auth/callback"


def build_authorization_url(state: str) -> str:
    """Return the Google page where the user picks an account."""
    query = urlencode(
        {
            "client_id": settings.GOOGLE_CLIENT_ID,
            "redirect_uri": _redirect_uri(),
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "prompt": "select_account",
        }
    )
    return f"{AUTHORIZATION_URL}?{query}"


def state_matches(state: str | None, cookie_state: str | None) -> bool:
    """Compare the state from the URL with the one in the cookie, in constant time."""
    if not state or not cookie_state:
        return False
    return secrets.compare_digest(state.encode(), cookie_state.encode())


async def fetch_profile(code: str) -> GoogleProfile:
    """Exchange an authorization code for the user's profile.

    Raises BadRequestError with OAUTH_FAILED if Google can't be reached or refuses, or with
    EMAIL_NOT_VERIFIED if Google has not verified the email.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS) as client:
            token_response = await client.post(
                TOKEN_URL,
                data={
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET.get_secret_value(),
                    "code": code,
                    "grant_type": "authorization_code",
                    "redirect_uri": _redirect_uri(),
                },
            )
            access_token = _json_object(token_response)["access_token"]
            userinfo_response = await client.get(
                USERINFO_URL, headers={"Authorization": f"Bearer {access_token}"}
            )
            profile = _json_object(userinfo_response)
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        # Only the type: messages can contain the code or a token.
        logger.warning("Google sign-in failed: %s", type(exc).__name__)
        raise oauth_failed() from None

    email, name = profile.get("email"), profile.get("name")
    if not isinstance(email, str) or not email:
        logger.warning("Google sign-in failed: no email in the profile")
        raise oauth_failed()
    if profile.get("email_verified") is not True:
        raise BadRequestError(
            "Verify your email address with Google, then try again.", "EMAIL_NOT_VERIFIED"
        )
    return GoogleProfile(email=email, full_name=name if isinstance(name, str) else None)


def _json_object(response: httpx.Response) -> dict[str, Any]:
    """Return the JSON object in a successful response, or raise HTTPError or ValueError."""
    response.raise_for_status()
    body = response.json()
    if not isinstance(body, dict):
        raise ValueError("Expected a JSON object")
    return body
