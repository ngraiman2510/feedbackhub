"""Registration, login, tokens, logout, and the profile."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update

from app.auth.jwt import create_refresh_token, decode_user_id, hash_token
from app.auth.passwords import verify_password
from app.config import settings
from app.database import SessionLocal
from app.models import RefreshToken, User
from tests.conftest import PASSWORD, Account, make_user

AUTH = "/api/v1/auth"
USER_KEYS = {"id", "email", "full_name", "is_active", "is_verified", "oauth_provider", "created_at"}


def register(client: TestClient, email: str, password: str = PASSWORD, **body: object) -> Any:
    return client.post(f"{AUTH}/register", json={"email": email, "password": password, **body})


def login(client: TestClient, email: str, password: str = PASSWORD) -> Any:
    return client.post(f"{AUTH}/login", data={"username": email, "password": password})


def refresh(client: TestClient, token: str) -> Any:
    return client.post(f"{AUTH}/refresh", json={"refresh_token": token})


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


# --- Register ---


def test_register_returns_user_without_password(client: TestClient) -> None:
    response = register(client, "  Alice@Example.COM ".strip(), full_name="  Alice  ")
    assert response.status_code == 201
    user = response.json()
    assert set(user) == USER_KEYS
    assert user["email"] == "alice@example.com"
    assert user["full_name"] == "Alice"
    assert user["is_verified"] is False
    assert user["oauth_provider"] is None
    assert "password" not in response.text
    with SessionLocal() as db:
        stored = db.scalar(select(User.hashed_password).where(User.id == user["id"]))
    assert stored is not None and stored != PASSWORD and stored.startswith("$2")
    assert verify_password(PASSWORD, stored)


def test_register_duplicate_email_ignores_case(client: TestClient) -> None:
    assert register(client, "alice@example.com").status_code == 201
    response = register(client, "ALICE@example.com")
    assert response.status_code == 409
    assert response.json()["code"] == "CONFLICT"


@pytest.mark.parametrize(
    "body",
    [
        {"email": "a@example.com", "password": "1234567"},
        {"email": "a@example.com", "password": "a" * 73},
        {"email": "a@example.com", "password": "é" * 37},  # 74 bytes
        {"email": "not-an-email", "password": PASSWORD},
        {"email": "a@example.com", "password": PASSWORD, "full_name": "a" * 101},
        {"email": "a@example.com", "password": PASSWORD, "full_name": "a\x00b"},
        {"password": PASSWORD},
    ],
)
def test_register_validation(client: TestClient, body: dict[str, str]) -> None:
    response = client.post(f"{AUTH}/register", json=body)
    assert response.status_code == 422
    # The handler never echoes the input, which may hold the password.
    assert "input" not in response.text
    assert body.get("password", "§") not in response.text


def test_password_of_exactly_72_bytes_works(client: TestClient) -> None:
    assert register(client, "long@example.com", "a" * 72).status_code == 201
    assert login(client, "long@example.com", "a" * 72).status_code == 200
    # bcrypt ignores bytes after 72, so the app must not accept a longer variant.
    assert login(client, "long@example.com", "a" * 73).status_code == 401


def test_blank_full_name_is_stored_as_null(client: TestClient) -> None:
    assert register(client, "a@example.com", full_name="   ").json()["full_name"] is None


def test_simultaneous_registrations_create_one_account(client: TestClient) -> None:
    with ThreadPoolExecutor(6) as pool:
        codes = sorted(
            pool.map(lambda _: register(client, "race@example.com").status_code, range(6))
        )
    assert codes == [201] + [409] * 5


# --- Login ---


def test_login_returns_tokens(client: TestClient, alice: Account) -> None:
    response = login(client, "ALICE@example.com")
    assert response.status_code == 200
    tokens = response.json()
    assert set(tokens) == {"access_token", "refresh_token", "token_type"}
    assert tokens["token_type"] == "bearer"
    assert decode_user_id(tokens["access_token"], "access") == alice.id
    assert decode_user_id(tokens["refresh_token"], "refresh") == alice.id
    me = client.get(f"{AUTH}/me", headers=bearer(tokens["access_token"]))
    assert me.json()["id"] == alice.id


def test_login_failures_look_the_same(client: TestClient, alice: Account) -> None:
    make_user("google@example.com", password=None, oauth_provider="google", is_verified=True)
    make_user("off@example.com", is_active=False)
    wrong = login(client, "alice@example.com", "wrong-password")
    assert wrong.status_code == 401
    assert wrong.json() == {"detail": "Incorrect email or password.", "code": "UNAUTHORIZED"}
    for email, password in [
        ("nobody@example.com", PASSWORD),
        ("google@example.com", PASSWORD),  # Google-only users have no password.
        ("google@example.com", ""),
        ("off@example.com", PASSWORD),
        ("not an email", PASSWORD),
    ]:
        response = login(client, email, password)
        assert response.status_code in (401, 422), email
        if response.status_code == 401:
            assert response.json() == wrong.json(), email


def test_tokens_are_unique_even_within_one_second(alice: Account) -> None:
    first, _ = create_refresh_token(alice.id)
    second, _ = create_refresh_token(alice.id)
    assert first != second


# --- Access tokens ---


def test_me_requires_a_token(client: TestClient) -> None:
    response = client.get(f"{AUTH}/me")
    assert response.status_code == 401
    assert response.json()["code"] == "UNAUTHORIZED"
    assert response.headers["www-authenticate"] == "Bearer"


def _payload(user_id: int, **changes: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "sub": str(user_id),
        "type": "access",
        "exp": datetime.now(UTC) + timedelta(hours=1),
    }
    payload.update(changes)
    return {key: value for key, value in payload.items() if value is not None}


def test_access_token_checks(client: TestClient, alice: Account) -> None:
    key = settings.SECRET_KEY.get_secret_value()
    good = jwt.encode(_payload(alice.id), key, "HS256")
    assert client.get(f"{AUTH}/me", headers=bearer(good)).status_code == 200

    inactive = make_user("off@example.com", is_active=False)
    forged = {
        "alg none": jwt.encode(_payload(alice.id), None, "none"),
        "other algorithm": jwt.encode(_payload(alice.id), key, "HS512"),
        "wrong key": jwt.encode(_payload(alice.id), "x" * 40, "HS256"),
        "expired": jwt.encode(_payload(alice.id, exp=1), key, "HS256"),
        "no expiry": jwt.encode({"sub": str(alice.id), "type": "access"}, key, "HS256"),
        "no type": jwt.encode(_payload(alice.id, type=None), key, "HS256"),
        "refresh type": jwt.encode(_payload(alice.id, type="refresh"), key, "HS256"),
        "bad subject": jwt.encode(_payload(alice.id, sub="abc"), key, "HS256"),
        "missing user": jwt.encode(_payload(99_999_999), key, "HS256"),
        "huge id": jwt.encode(_payload(alice.id, sub="9" * 30), key, "HS256"),
        "inactive user": jwt.encode(_payload(inactive.id), key, "HS256"),
        "garbage": "not-a-token",
    }
    for name, token in forged.items():
        assert client.get(f"{AUTH}/me", headers=bearer(token)).status_code == 401, name


def test_refresh_token_is_not_an_access_token(client: TestClient, alice: Account) -> None:
    tokens = login(client, alice.email).json()
    assert client.get(f"{AUTH}/me", headers=bearer(tokens["refresh_token"])).status_code == 401
    assert refresh(client, tokens["access_token"]).status_code == 401


# --- Refresh ---


def test_refresh_rotates_and_old_token_stops_working(client: TestClient, alice: Account) -> None:
    tokens = login(client, alice.email).json()
    rotated = refresh(client, tokens["refresh_token"])
    assert rotated.status_code == 200
    new = rotated.json()
    assert new["refresh_token"] != tokens["refresh_token"]
    used = refresh(client, tokens["refresh_token"])
    assert used.status_code == 401
    assert used.json()["code"] == "UNAUTHORIZED"
    assert refresh(client, new["refresh_token"]).status_code == 200


def test_only_the_refresh_token_hash_is_stored(client: TestClient, alice: Account) -> None:
    token = login(client, alice.email).json()["refresh_token"]
    with SessionLocal() as db:
        stored = db.scalars(select(RefreshToken.token)).all()
    assert stored == [hash_token(token)]
    assert token not in stored


def test_expired_and_revoked_refresh_tokens_are_rejected(
    client: TestClient, alice: Account
) -> None:
    expired = login(client, alice.email).json()["refresh_token"]
    revoked = login(client, alice.email).json()["refresh_token"]
    with SessionLocal() as db:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.token == hash_token(expired))
            .values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
        )
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.token == hash_token(revoked))
            .values(revoked=True)
        )
        db.commit()
    assert refresh(client, expired).status_code == 401
    assert refresh(client, revoked).status_code == 401
    assert refresh(client, "garbage").status_code == 401


def test_refresh_rejected_for_inactive_user(client: TestClient, alice: Account) -> None:
    token = login(client, alice.email).json()["refresh_token"]
    with SessionLocal() as db:
        db.execute(update(User).where(User.id == alice.id).values(is_active=False))
        db.commit()
    assert refresh(client, token).status_code == 401


def test_simultaneous_refreshes_with_one_token_succeed_once(
    client: TestClient, alice: Account
) -> None:
    token = login(client, alice.email).json()["refresh_token"]
    with ThreadPoolExecutor(5) as pool:
        codes = sorted(pool.map(lambda _: refresh(client, token).status_code, range(5)))
    assert codes == [200, 401, 401, 401, 401]


# --- Logout ---


def test_logout_revokes_own_refresh_token(client: TestClient, alice: Account) -> None:
    tokens = login(client, alice.email).json()
    response = client.post(
        f"{AUTH}/logout",
        json={"refresh_token": tokens["refresh_token"]},
        headers=bearer(tokens["access_token"]),
    )
    assert response.status_code == 204
    assert response.content == b""
    assert refresh(client, tokens["refresh_token"]).status_code == 401


def test_logout_cannot_revoke_someone_elses_token(
    client: TestClient, alice: Account, bob: Account
) -> None:
    bobs = login(client, bob.email).json()
    response = client.post(
        f"{AUTH}/logout", json={"refresh_token": bobs["refresh_token"]}, headers=alice.headers
    )
    assert response.status_code == 204
    assert refresh(client, bobs["refresh_token"]).status_code == 200


def test_logout_body_is_optional_but_login_is_not(client: TestClient, alice: Account) -> None:
    for body in (None, {}, {"refresh_token": None}):
        response = client.post(f"{AUTH}/logout", json=body, headers=alice.headers)
        assert response.status_code == 204
    assert client.post(f"{AUTH}/logout", json={}).status_code == 401


# --- Profile ---


def test_get_and_update_profile(client: TestClient, alice: Account) -> None:
    me = client.get(f"{AUTH}/me", headers=alice.headers).json()
    assert set(me) == USER_KEYS
    assert me["full_name"] == "Alice"

    unchanged = client.put(f"{AUTH}/me", json={}, headers=alice.headers).json()
    assert unchanged["full_name"] == "Alice"

    trimmed = client.put(f"{AUTH}/me", json={"full_name": "  Al  "}, headers=alice.headers)
    assert trimmed.json()["full_name"] == "Al"

    cleared = client.put(
        f"{AUTH}/me",
        json={"full_name": None, "email": "evil@example.com", "is_verified": True},
        headers=alice.headers,
    ).json()
    assert cleared["full_name"] is None
    assert cleared["email"] == "alice@example.com"
    assert cleared["is_verified"] is False

    assert (
        client.put(f"{AUTH}/me", json={"full_name": "x" * 101}, headers=alice.headers).status_code
        == 422
    )


def test_register_then_login_full_round_trip(client: TestClient) -> None:
    assert register(client, "new@example.com").status_code == 201
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(User)) == 1
    tokens = login(client, "new@example.com").json()
    assert client.get(f"{AUTH}/me", headers=bearer(tokens["access_token"])).status_code == 200
