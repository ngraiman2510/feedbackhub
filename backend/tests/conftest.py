"""Shared fixtures.

The app is pointed at the `feedbackhub_test` database before anything imports `app.database`,
so request handlers, background workers, and startup recovery all use it. Every external
service is replaced by a fake, and any attempt to reach the network fails the test.
"""

import json
import logging
import smtplib
import socket
import threading
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from email.message import EmailMessage
from pathlib import Path
from typing import Any

import bcrypt
import pytest
from pydantic import SecretStr
from sqlalchemy.engine import make_url

from app.config import settings

TEST_DATABASE = "feedbackhub_test"

if make_url(settings.TEST_DATABASE_URL or "postgresql:///").database != TEST_DATABASE:
    raise RuntimeError(f"TEST_DATABASE_URL must point at the {TEST_DATABASE} database")

# Must happen before app.database creates the engine.
settings.DATABASE_URL = settings.TEST_DATABASE_URL
# Fake credentials, so nothing can use the real ones from .env.
settings.OPENAI_API_KEY = SecretStr("sk-test-key")
settings.SENTIMENT_MODEL = "test-sentiment-model"
settings.SMTP_HOST = "smtp.example.com"
settings.SMTP_PORT = 587
settings.SMTP_USERNAME = "sender@example.com"
settings.SMTP_PASSWORD = SecretStr("smtp-test-password")
settings.EMAIL_FROM_NAME = "FeedbackHub"
settings.GOOGLE_CLIENT_ID = "test-client-id"
settings.GOOGLE_CLIENT_SECRET = SecretStr("google-test-secret")
settings.FRONTEND_URL = "http://localhost:3000"
settings.PASSWORD_RESET_EXPIRE_MINUTES = 30


# --- No network ---

_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "testserver", None}
_real_connect = socket.socket.connect
_real_connect_ex = socket.socket.connect_ex
_real_getaddrinfo = socket.getaddrinfo


def _check_address(sock: socket.socket, address: Any) -> None:
    """Allow Unix sockets and loopback addresses only."""
    if sock.family == getattr(socket, "AF_UNIX", None):
        return
    host = address[0] if isinstance(address, tuple) else address
    if host not in _LOCAL_HOSTS:
        raise RuntimeError(f"Tests must not use the network (tried {host!r})")


def _guarded_connect(self: socket.socket, address: Any) -> None:
    _check_address(self, address)
    _real_connect(self, address)


def _guarded_connect_ex(self: socket.socket, address: Any) -> int:
    _check_address(self, address)
    return _real_connect_ex(self, address)


def _guarded_getaddrinfo(host: Any, *args: Any, **kwargs: Any) -> Any:
    if host not in _LOCAL_HOSTS:
        raise RuntimeError(f"Tests must not use the network (tried {host!r})")
    return _real_getaddrinfo(host, *args, **kwargs)


socket.socket.connect = _guarded_connect  # type: ignore[method-assign,assignment]
socket.socket.connect_ex = _guarded_connect_ex  # type: ignore[method-assign,assignment]
socket.getaddrinfo = _guarded_getaddrinfo

# Low bcrypt cost keeps tests fast. Production uses the library default.
_real_gensalt = bcrypt.gensalt
bcrypt.gensalt = lambda rounds=12, prefix=b"2b": _real_gensalt(4, prefix)

# Imported only now, so the engine uses the test database.
import httpx  # noqa: E402
import httpx2  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from openai import OpenAI  # noqa: E402
from sqlalchemy import text  # noqa: E402

from alembic import command  # noqa: E402
from app.auth.jwt import create_access_token  # noqa: E402
from app.auth.passwords import hash_password  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.rate_limit import limiter  # noqa: E402
from app.services import sentiment_service  # noqa: E402

assert engine.url.database == TEST_DATABASE, "Tests must only ever use feedbackhub_test"

# Saved before any test replaces it.
REAL_GET_OPENAI_CLIENT = sentiment_service.get_openai_client
BACKEND_DIR = Path(__file__).resolve().parent.parent
PASSWORD = "password123"
PASSWORD_HASH = hash_password(PASSWORD)


# --- Database ---


def _alembic_config() -> Config:
    """Alembic reads the URL from `settings`, which now names the test database."""
    return Config(str(BACKEND_DIR / "alembic.ini"))


@pytest.fixture(scope="session", autouse=True)
def _database() -> Iterator[None]:
    """Build the schema from scratch with the migrations, once per run."""
    assert engine.url.database == TEST_DATABASE
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
    config = _alembic_config()
    command.upgrade(config, "head")
    # The downgrade must work too, and leave nothing behind.
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    yield
    sentiment_service._work_queue.join()


def _truncate() -> None:
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


# --- Fakes for external services ---


class FakeSMTP:
    """Stands in for smtplib.SMTP and records what would have been sent."""

    sent: list[EmailMessage]
    calls: list[tuple[Any, ...]]
    fail: Exception | None

    def __init__(self, host: str, port: int, timeout: float | None = None) -> None:
        type(self).calls.append(("connect", host, port, timeout))

    def __enter__(self) -> "FakeSMTP":
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def starttls(self, context: Any = None) -> None:
        type(self).calls.append(("starttls", context is not None and context.check_hostname))

    def login(self, user: str, password: str) -> None:
        type(self).calls.append(("login", user))

    def send_message(self, message: EmailMessage) -> None:
        if type(self).fail is not None:
            raise type(self).fail  # type: ignore[misc]
        type(self).sent.append(message)


@pytest.fixture
def smtp(monkeypatch: pytest.MonkeyPatch) -> type[FakeSMTP]:
    """A fresh fake SMTP class with empty records."""
    fake = type("RecordingSMTP", (FakeSMTP,), {"sent": [], "calls": [], "fail": None})
    monkeypatch.setattr(smtplib, "SMTP", fake)
    return fake


def openai_body(
    text_value: str | None = None,
    *,
    status: str = "completed",
    refusal: str | None = None,
    error: dict[str, str] | None = None,
    output: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Build a Responses API body."""
    if output is None:
        content: dict[str, Any] = (
            {"type": "refusal", "refusal": refusal}
            if refusal
            else {"type": "output_text", "text": text_value, "annotations": []}
        )
        output = [
            {"type": "reasoning", "id": "rs_1", "summary": []},
            {
                "type": "message",
                "id": "msg_1",
                "role": "assistant",
                "status": "completed",
                "content": [content],
            },
        ]
    return {
        "id": "resp_1",
        "object": "response",
        "created_at": 1,
        "model": settings.SENTIMENT_MODEL,
        "status": status,
        "output": output,
        "error": error,
        "incomplete_details": {"reason": "max_output_tokens"} if status == "incomplete" else None,
        "parallel_tool_calls": True,
        "tool_choice": "auto",
        "tools": [],
    }


def sentiment_reply(label: str = "positive", score: float = 0.8) -> httpx2.Response:
    """A successful structured answer."""
    return httpx2.Response(200, json=openai_body(json.dumps({"label": label, "score": score})))


@dataclass
class FakeOpenAI:
    """Serves the OpenAI API from a handler and records every request body."""

    handler: Callable[[httpx2.Request], httpx2.Response] = lambda _: sentiment_reply()
    requests: list[dict[str, Any]] = field(default_factory=list)
    lock: threading.Lock = field(default_factory=threading.Lock)

    def _transport(self, request: httpx2.Request) -> httpx2.Response:
        with self.lock:
            self.requests.append(json.loads(request.content))
        return self.handler(request)

    def client(self) -> OpenAI:
        """An SDK client whose requests never leave the process."""
        return OpenAI(
            api_key="sk-test-key",
            max_retries=0,
            http_client=httpx2.Client(transport=httpx2.MockTransport(self._transport)),
        )

    def reply(self, label: str = "positive", score: float = 0.8) -> None:
        """Answer every request with this sentiment."""
        self.handler = lambda _: sentiment_reply(label, score)


@pytest.fixture
def openai_mock(monkeypatch: pytest.MonkeyPatch) -> FakeOpenAI:
    """Replace the OpenAI client for the whole test."""
    fake = FakeOpenAI()
    client = fake.client()
    monkeypatch.setattr(
        sentiment_service,
        "get_openai_client",
        lambda: client if settings.openai_configured else None,
    )
    return fake


@dataclass
class FakeGoogle:
    """Serves Google's token and userinfo endpoints."""

    token: tuple[int, Any] = (200, {"access_token": "google-access-token"})
    profile: tuple[int, Any] = (200, {})
    error: Exception | None = None
    requests: list[httpx.Request] = field(default_factory=list)
    client_kwargs: list[dict[str, Any]] = field(default_factory=list)

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.error is not None:
            raise self.error
        status, body = self.token if "token" in request.url.path else self.profile
        if isinstance(body, bytes):
            return httpx.Response(status, content=body)
        return httpx.Response(status, json=body)

    def set_profile(self, **profile: Any) -> None:
        self.profile = (200, profile)


@pytest.fixture
def google_mock(monkeypatch: pytest.MonkeyPatch) -> FakeGoogle:
    """Route Google's HTTP calls to a fake."""
    fake = FakeGoogle()
    real_client = httpx.AsyncClient

    def make_client(**kwargs: Any) -> httpx.AsyncClient:
        fake.client_kwargs.append(kwargs)
        return real_client(transport=httpx.MockTransport(fake.handle), **kwargs)

    from app.auth import google

    monkeypatch.setattr(google.httpx, "AsyncClient", make_client)
    return fake


@pytest.fixture(autouse=True)
def _isolate(
    smtp: type[FakeSMTP], openai_mock: FakeOpenAI, monkeypatch: pytest.MonkeyPatch
) -> Iterator[None]:
    """Fake every service, turn rate limits off, and empty the database afterwards."""
    limiter.reset()
    monkeypatch.setattr(limiter, "enabled", False)
    yield
    # Let background analyses finish before their rows disappear.
    sentiment_service._work_queue.join()
    app.dependency_overrides.clear()
    limiter.reset()
    _truncate()


# --- Clients and accounts ---


@pytest.fixture
def client() -> Iterator[TestClient]:
    """A client without the startup hook, so recovery doesn't run in ordinary tests."""
    test_client = TestClient(app, raise_server_exceptions=False)
    yield test_client
    test_client.close()


@dataclass(frozen=True)
class Account:
    """A user with an access token."""

    id: int
    email: str

    @property
    def headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {create_access_token(self.id)}"}


def make_user(
    email: str,
    *,
    password: str | None = PASSWORD,
    is_active: bool = True,
    is_verified: bool = False,
    full_name: str | None = None,
    oauth_provider: str | None = None,
) -> Account:
    """Insert a user directly, which is much faster than registering."""
    with SessionLocal() as db:
        user = User(
            email=email,
            hashed_password=PASSWORD_HASH
            if password == PASSWORD
            else (hash_password(password) if password else None),
            is_active=is_active,
            is_verified=is_verified,
            full_name=full_name,
            oauth_provider=oauth_provider,
        )
        db.add(user)
        db.commit()
        return Account(user.id, user.email)


@pytest.fixture
def alice() -> Account:
    return make_user("alice@example.com", full_name="Alice")


@pytest.fixture
def bob() -> Account:
    return make_user("bob@example.com", full_name="Bob")


@pytest.fixture
def log_capture(caplog: pytest.LogCaptureFixture) -> pytest.LogCaptureFixture:
    """Capture every log record, from every logger, at DEBUG."""
    caplog.set_level(logging.DEBUG)
    return caplog
