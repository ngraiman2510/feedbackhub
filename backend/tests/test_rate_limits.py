"""Per-IP rate limits on the auth endpoints. The submission limit is in test_public_forms."""

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.rate_limit import limiter
from tests.conftest import Account

AUTH = "/api/v1/auth"


@pytest.fixture
def limited(monkeypatch: pytest.MonkeyPatch) -> None:
    limiter.reset()
    monkeypatch.setattr(limiter, "enabled", True)


CASES: dict[str, tuple[Callable[[TestClient], Any], int]] = {
    "register": (
        lambda c: c.post(
            f"{AUTH}/register", json={"email": "alice@example.com", "password": "password123"}
        ),
        10,
    ),
    "login": (
        lambda c: c.post(f"{AUTH}/login", data={"username": "x@example.com", "password": "pw"}),
        10,
    ),
    "refresh": (lambda c: c.post(f"{AUTH}/refresh", json={"refresh_token": "x"}), 10),
    "forgot-password": (
        lambda c: c.post(f"{AUTH}/forgot-password", json={"email": "x@example.com"}),
        5,
    ),
    "reset-password": (
        lambda c: c.post(f"{AUTH}/reset-password", json={"token": "x", "password": "password123"}),
        10,
    ),
}


@pytest.mark.parametrize("name", CASES)
@pytest.mark.usefixtures("limited", "alice")
def test_auth_rate_limits(client: TestClient, name: str) -> None:
    call, allowed = CASES[name]
    codes = [call(client).status_code for _ in range(allowed + 1)]
    assert 429 not in codes[:allowed], codes
    assert codes[-1] == 429
    response = call(client)
    assert response.json() == {
        "detail": "Too many requests. Please try again later.",
        "code": "RATE_LIMITED",
    }
    assert int(response.headers["retry-after"]) > 0


@pytest.mark.usefixtures("limited")
def test_limits_are_per_endpoint(client: TestClient, alice: Account) -> None:
    for _ in range(10):
        client.post(f"{AUTH}/refresh", json={"refresh_token": "x"})
    assert client.post(f"{AUTH}/refresh", json={"refresh_token": "x"}).status_code == 429
    login = client.post(f"{AUTH}/login", data={"username": alice.email, "password": "password123"})
    assert login.status_code == 200
    # Endpoints without a limit are unaffected.
    for _ in range(15):
        assert client.get(f"{AUTH}/me", headers=alice.headers).status_code == 200
