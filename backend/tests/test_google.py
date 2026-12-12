"""Google sign-in, with Google's endpoints served by a fake."""

from typing import Any
from urllib.parse import parse_qs, urlparse

import httpx
import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.auth.google import GoogleProfile
from app.config import settings
from app.database import SessionLocal
from app.models import User
from app.services import auth_service
from tests.conftest import PASSWORD, FakeGoogle, make_user

AUTH = "/api/v1/auth"


def start(client: TestClient) -> tuple[httpx2.Response, dict[str, list[str]]]:
    response = client.get(f"{AUTH}/google")
    assert response.status_code == 200, response.text
    query = parse_qs(urlparse(response.json()["authorization_url"]).query)
    return response, query


def sign_in(client: TestClient, google: FakeGoogle, **profile: Any) -> httpx2.Response:
    client.cookies.clear()
    _, query = start(client)
    google.set_profile(**profile)
    return client.get(
        f"{AUTH}/google/callback", params={"code": "auth-code", "state": query["state"][0]}
    )


def login(client: TestClient, email: str, password: str = PASSWORD) -> httpx2.Response:
    return client.post(f"{AUTH}/login", data={"username": email, "password": password})


def test_authorization_url_and_state_cookie(client: TestClient) -> None:
    response, query = start(client)
    assert set(response.json()) == {"authorization_url"}
    assert response.json()["authorization_url"].startswith(
        "https://accounts.google.com/o/oauth2/v2/auth?"
    )
    assert query["client_id"] == ["test-client-id"]
    assert query["redirect_uri"] == ["http://localhost:3000/auth/callback"]
    assert query["response_type"] == ["code"]
    assert query["scope"] == ["openid email profile"]
    cookie = response.headers["set-cookie"]
    assert f"oauth_state={query['state'][0]}" in cookie
    assert "HttpOnly" in cookie
    assert "SameSite=lax" in cookie
    assert "Path=/api/v1/auth/google" in cookie
    assert "Max-Age=600" in cookie
    assert "Secure" not in cookie
    assert "google-test-secret" not in response.text


def test_state_cookie_is_secure_on_https(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "FRONTEND_URL", "https://app.example.com")
    response, _ = start(client)
    assert "Secure" in response.headers["set-cookie"]


def test_not_configured_returns_503(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    response = client.get(f"{AUTH}/google")
    assert response.status_code == 503
    assert response.json()["code"] == "GOOGLE_NOT_CONFIGURED"
    callback = client.get(f"{AUTH}/google/callback", params={"code": "x", "state": "y"})
    assert callback.status_code == 503


def test_wrong_state_is_rejected_before_calling_google(
    client: TestClient, google_mock: FakeGoogle
) -> None:
    start(client)
    response = client.get(f"{AUTH}/google/callback", params={"code": "x", "state": "wrong"})
    assert response.status_code == 400
    assert response.json()["code"] == "OAUTH_FAILED"
    assert "Max-Age=0" in response.headers["set-cookie"]
    assert google_mock.requests == []


@pytest.mark.parametrize(
    "params",
    [{"code": "x", "state": "y"}, {}, {"code": "x"}, {"error": "access_denied"}],
)
def test_missing_cookie_or_params_fail(
    client: TestClient, google_mock: FakeGoogle, params: dict[str, str]
) -> None:
    client.cookies.clear()
    response = client.get(f"{AUTH}/google/callback", params=params)
    assert response.status_code == 400
    assert response.json()["code"] == "OAUTH_FAILED"
    assert google_mock.requests == []


def test_state_cookie_works_once(client: TestClient, google_mock: FakeGoogle) -> None:
    _, query = start(client)
    google_mock.set_profile(email="new@example.com", email_verified=True)
    state = query["state"][0]
    first = client.get(f"{AUTH}/google/callback", params={"code": "c", "state": state})
    assert first.status_code == 200
    second = client.get(f"{AUTH}/google/callback", params={"code": "c", "state": state})
    assert second.status_code == 400


def test_new_google_user_is_created(client: TestClient, google_mock: FakeGoogle) -> None:
    response = sign_in(
        client, google_mock, email="New@Example.com", email_verified=True, name="New\x00 User"
    )
    assert response.status_code == 200, response.text
    tokens = response.json()
    assert set(tokens) == {"access_token", "refresh_token", "token_type"}
    assert "Max-Age=0" in response.headers["set-cookie"]
    me = client.get(f"{AUTH}/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    user = me.json()
    assert user["email"] == "new@example.com"
    assert user["is_verified"] is True
    assert user["oauth_provider"] == "google"
    assert user["full_name"] == "New User"
    with SessionLocal() as db:
        assert db.scalar(select(User.hashed_password).where(User.id == user["id"])) is None

    # What was sent to Google.
    token_request, userinfo_request = google_mock.requests
    form = parse_qs(token_request.content.decode())
    assert form["code"] == ["auth-code"]
    assert form["client_secret"] == ["google-test-secret"]
    assert form["grant_type"] == ["authorization_code"]
    assert form["redirect_uri"] == ["http://localhost:3000/auth/callback"]
    assert userinfo_request.headers["authorization"] == "Bearer google-access-token"
    assert google_mock.client_kwargs[0]["timeout"] == 10


@pytest.mark.parametrize("verified", [False, "true", None])
def test_unverified_email_is_rejected(
    client: TestClient, google_mock: FakeGoogle, verified: object
) -> None:
    response = sign_in(client, google_mock, email="nv@example.com", email_verified=verified)
    assert response.status_code == 400
    assert response.json()["code"] == "EMAIL_NOT_VERIFIED"
    assert "Max-Age=0" in response.headers["set-cookie"]
    with SessionLocal() as db:
        assert db.scalar(select(User).where(User.email == "nv@example.com")) is None


def test_linking_unverified_password_account_removes_old_access(
    client: TestClient, google_mock: FakeGoogle
) -> None:
    make_user("victim@example.com", is_verified=False)
    squatter = login(client, "victim@example.com").json()
    response = sign_in(client, google_mock, email="victim@example.com", email_verified=True)
    assert response.status_code == 200
    assert login(client, "victim@example.com").status_code == 401
    assert (
        client.post(
            f"{AUTH}/refresh", json={"refresh_token": squatter["refresh_token"]}
        ).status_code
        == 401
    )
    assert (
        client.post(
            f"{AUTH}/refresh", json={"refresh_token": response.json()["refresh_token"]}
        ).status_code
        == 200
    )
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "victim@example.com"))
        assert user is not None
        assert user.is_verified and user.oauth_provider == "google"


def test_linking_verified_account_keeps_password_and_sessions(
    client: TestClient, google_mock: FakeGoogle
) -> None:
    make_user("alice@example.com", is_verified=True, full_name="Alice")
    session = login(client, "alice@example.com").json()
    response = sign_in(
        client, google_mock, email="alice@example.com", email_verified=True, name="Other"
    )
    assert response.status_code == 200
    assert login(client, "alice@example.com").status_code == 200
    assert (
        client.post(f"{AUTH}/refresh", json={"refresh_token": session["refresh_token"]}).status_code
        == 200
    )
    with SessionLocal() as db:
        assert db.scalar(select(User.full_name).where(User.email == "alice@example.com")) == "Alice"


def test_inactive_user_cannot_sign_in(client: TestClient, google_mock: FakeGoogle) -> None:
    make_user("off@example.com", is_active=False, is_verified=True)
    response = sign_in(client, google_mock, email="off@example.com", email_verified=True)
    assert response.status_code == 400
    assert response.json()["code"] == "OAUTH_FAILED"


@pytest.mark.parametrize(
    ("token", "profile", "error"),
    [
        ((400, {"error": "invalid_grant"}), (200, {}), None),
        ((200, b"<html>"), (200, {}), None),
        ((200, [1, 2]), (200, {}), None),
        ((200, {}), (200, {}), None),
        ((200, {"access_token": "t"}), (500, {}), None),
        ((200, {"access_token": "t"}), (200, {"email_verified": True}), None),
        ((200, {"access_token": "t"}), (200, {"email": "", "email_verified": True}), None),
        ((200, {}), (200, {}), httpx.ReadTimeout("auth-code timed out")),
        ((200, {}), (200, {}), httpx.ConnectError("no route")),
    ],
)
def test_google_errors_become_oauth_failed(
    client: TestClient,
    google_mock: FakeGoogle,
    log_capture: pytest.LogCaptureFixture,
    token: tuple[int, Any],
    profile: tuple[int, Any],
    error: Exception | None,
) -> None:
    client.cookies.clear()
    _, query = start(client)
    google_mock.token, google_mock.profile, google_mock.error = token, profile, error
    response = client.get(
        f"{AUTH}/google/callback", params={"code": "auth-code", "state": query["state"][0]}
    )
    assert response.status_code == 400
    assert response.json()["code"] == "OAUTH_FAILED"
    app_logs = "\n".join(
        record.getMessage() for record in log_capture.records if record.name.startswith("app")
    )
    assert "auth-code" not in app_logs
    assert "google-test-secret" not in app_logs


def test_invalid_email_from_google_is_rejected() -> None:
    with SessionLocal() as db:
        with pytest.raises(Exception) as caught:
            auth_service.login_with_google(db, GoogleProfile(email="not-an-email", full_name=None))
    assert getattr(caught.value, "code", None) == "OAUTH_FAILED"


def test_long_google_name_is_cut_to_fit(client: TestClient, google_mock: FakeGoogle) -> None:
    response = sign_in(
        client, google_mock, email="long@example.com", email_verified=True, name="  " + "n" * 150
    )
    assert response.status_code == 200
    with SessionLocal() as db:
        name = db.scalar(select(User.full_name).where(User.email == "long@example.com"))
    assert name == "n" * 100
