"""Rules that hold across every endpoint, plus app-wide plumbing."""

import json
import re
from typing import Any

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.database import Base, engine
from app.main import app
from app.services import sentiment_service
from tests.conftest import Account
from tests.helpers import (
    API,
    FEEDBACK_VALUES,
    REVIEW_VALUES,
    add_feedback,
    create_form,
    create_project,
    submit,
)

# Endpoints that need no login.
PUBLIC_AUTH = {
    ("POST", f"{API}/auth/register"),
    ("POST", f"{API}/auth/login"),
    ("POST", f"{API}/auth/refresh"),
    ("POST", f"{API}/auth/forgot-password"),
    ("POST", f"{API}/auth/reset-password"),
    ("GET", f"{API}/auth/google"),
    ("GET", f"{API}/auth/google/callback"),
}


def api_routes() -> list[tuple[str, str]]:
    """Every API endpoint, read from the OpenAPI schema."""
    return [
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        if path.startswith(API)
        for method in operations
    ]


def private_routes() -> list[tuple[str, str]]:
    return [
        (method, path)
        for method, path in api_routes()
        if (method, path) not in PUBLIC_AUTH and not path.startswith(f"{API}/public/")
    ]


def test_route_inventory() -> None:
    """Every endpoint in the contract exists, and nothing else."""
    assert len(api_routes()) == 39
    assert len(private_routes()) == 29


@pytest.mark.parametrize(("method", "path"), private_routes())
def test_every_private_endpoint_needs_a_token(client: TestClient, method: str, path: str) -> None:
    url = re.sub(r"\{[^}]+\}", "1", path)
    response = client.request(method, url)
    assert response.status_code == 401, (method, path)
    assert response.json()["code"] == "UNAUTHORIZED"
    bad = client.request(method, url, headers={"Authorization": "Bearer nonsense"})
    assert bad.status_code == 401


def test_other_users_get_404_for_every_resource(
    client: TestClient, alice: Account, bob: Account
) -> None:
    project = create_project(client, alice)
    pid = project["id"]
    form = create_form(client, alice, pid, "feedback")
    review_form = create_form(client, alice, pid, "review")
    submit(client, review_form, REVIEW_VALUES)
    feedback = add_feedback(client, alice, pid)
    target = add_feedback(client, alice, pid, "target")
    sentiment_service._work_queue.join()
    ids = {
        "project_id": pid,
        "form_id": form["id"],
        "feedback_id": feedback["id"],
        "review_id": 1,
    }
    bodies: dict[tuple[str, str], Any] = {
        ("POST", f"{API}/projects/{{project_id}}/forms"): {
            "title": "x",
            "purpose": "review",
            "fields": [],
        },
        ("PUT", f"{API}/projects/{{project_id}}"): {"name": "x"},
        ("PUT", f"{API}/forms/{{form_id}}"): {"title": "x"},
        ("POST", f"{API}/projects/{{project_id}}/feedback"): {"title": "x", "category": "bug"},
        ("PUT", f"{API}/feedback/{{feedback_id}}"): {"title": "x"},
        ("POST", f"{API}/feedback/{{feedback_id}}/merge"): {"target_id": target["id"]},
        ("PUT", f"{API}/reviews/{{review_id}}/status"): {"status": "approved"},
    }
    checked = 0
    for method, path in private_routes():
        if "{" not in path:
            continue
        url = path.format(**ids)
        response = client.request(method, url, json=bodies.get((method, path)), headers=bob.headers)
        assert response.status_code == 404, (method, path, response.text)
        assert response.json()["code"] == "NOT_FOUND"
        checked += 1
    assert checked == 24
    # Nothing changed for the owner.
    assert client.get(f"{API}/projects/{pid}", headers=alice.headers).json()["name"] == "Acme"
    assert client.get(f"{API}/feedback/{feedback['id']}", headers=alice.headers).status_code == 200
    assert client.get(f"{API}/forms/{form['id']}", headers=alice.headers).status_code == 200


def test_no_response_schema_exposes_a_password_hash() -> None:
    assert "hashed_password" not in json.dumps(app.openapi())


def test_responses_never_contain_hashes_and_public_ones_never_contain_emails(
    client: TestClient, alice: Account
) -> None:
    project = create_project(client, alice, is_public=True)
    form = create_form(client, alice, project["id"], "feedback")
    review_form = create_form(client, alice, project["id"], "review")
    submit(client, form, FEEDBACK_VALUES, submitter_email="secret@example.com")
    submit(
        client,
        review_form,
        REVIEW_VALUES,
        submitter_email="secret@example.com",
        submitter_name="Rae",
    )
    client.put(f"{API}/reviews/1/status", json={"status": "approved"}, headers=alice.headers)

    private_bodies = [
        client.get(f"{API}/auth/me", headers=alice.headers).text,
        client.put(f"{API}/auth/me", json={"full_name": "A"}, headers=alice.headers).text,
        client.post(
            f"{API}/auth/register", json={"email": "n@example.com", "password": "password123"}
        ).text,
        client.get(f"{API}/projects/{project['id']}/feedback", headers=alice.headers).text,
    ]
    for body in private_bodies:
        assert "$2b$" not in body and "hashed_password" not in body

    public_bodies = [
        client.get(f"{API}/public/projects/{project['slug']}").text,
        client.get(f"{API}/public/forms/{form['slug']}").text,
        submit(client, form, FEEDBACK_VALUES, submitter_email="secret@example.com").text,
    ]
    for body in public_bodies:
        assert "secret@example.com" not in body
        assert "@" not in body


def test_health(client: TestClient) -> None:
    assert client.get("/health").json() == {"status": "healthy"}


def test_unknown_route_uses_error_shape(client: TestClient) -> None:
    response = client.get(f"{API}/nope")
    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found", "code": "NOT_FOUND"}


def test_invalid_text_returns_400_or_422(client: TestClient, alice: Account) -> None:
    project = create_project(client, alice)
    for path in (f"/projects/{project['id']}/feedback", "/projects"):
        response = client.post(
            API + path,
            content='{"title":"x\\ud800","name":"x\\ud800","category":"bug"}',
            headers={**alice.headers, "content-type": "application/json"},
        )
        assert response.status_code in (400, 422)


def test_unexpected_errors_hide_details(
    client: TestClient, alice: Account, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.services import project_service

    def boom(*_: object) -> None:
        raise RuntimeError("secret internals")

    monkeypatch.setattr(project_service, "list_projects", boom)
    response = client.get(f"{API}/projects", headers=alice.headers)
    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error", "code": "INTERNAL_ERROR"}
    assert "secret" not in response.text


def test_cors_allows_the_frontend_only(client: TestClient) -> None:
    allowed = client.options(
        f"{API}/projects",
        headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"},
    )
    assert allowed.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert allowed.headers["access-control-allow-credentials"] == "true"
    denied = client.options(
        f"{API}/projects",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in denied.headers


# --- Request size limit ---


def test_large_bodies_are_rejected_before_reading(client: TestClient, alice: Account) -> None:
    project = create_project(client, alice)
    big = json.dumps({"title": "x", "category": "bug", "description": "x" * 1_000_001})
    response = client.post(
        f"{API}/projects/{project['id']}/feedback",
        content=big,
        headers={**alice.headers, "content-type": "application/json"},
    )
    assert response.status_code == 413
    assert response.json() == {"detail": "Request body is too large", "code": "PAYLOAD_TOO_LARGE"}
    # Public endpoints too, without any login.
    public = client.post(
        f"{API}/public/forms/abc/responses",
        content=b"{" + b" " * 1_000_000 + b"}",
        headers={"content-type": "application/json"},
    )
    assert public.status_code == 413


def test_body_at_the_limit_is_accepted(client: TestClient, alice: Account) -> None:
    body = json.dumps({"name": "Acme"}).encode()
    body = body[:-1] + b" " * (1_000_000 - len(body)) + b"}"
    assert len(body) == 1_000_000
    response = client.post(
        f"{API}/projects",
        content=body,
        headers={**alice.headers, "content-type": "application/json"},
    )
    assert response.status_code == 201


@pytest.mark.parametrize("length", ["abc", "-1", "1e9", "1000001"])
def test_bad_content_length_is_rejected(client: TestClient, length: str) -> None:
    response = client.post(f"{API}/auth/login", content=b"x", headers={"content-length": length})
    assert response.status_code == 413
    assert response.json()["code"] == "PAYLOAD_TOO_LARGE"


# --- Settings ---

GOOD_KEY = "k" * 32


@pytest.mark.parametrize(
    "key",
    [
        "short",
        "k" * 31,
        "your-secret-key-change-in-production",
        "your-" + "x" * 40,
        "x" * 20 + "change-in-production" + "x" * 20,
    ],
)
def test_settings_reject_weak_secret_keys(key: str) -> None:
    with pytest.raises(ValidationError) as caught:
        Settings(DATABASE_URL="postgresql:///x", SECRET_KEY=key, _env_file=None)
    assert key not in str(caught.value)  # The key is never echoed.


def test_settings_accept_strong_key_and_parse_values() -> None:
    settings = Settings(
        DATABASE_URL="postgresql:///x",
        SECRET_KEY=GOOD_KEY,
        ALLOWED_ORIGINS="http://a.example/, http://b.example",
        FRONTEND_URL="https://app.example/",
        LOG_LEVEL="debug",
        SMTP_PORT="",
        _env_file=None,
    )
    assert settings.SECRET_KEY.get_secret_value() == GOOD_KEY
    assert settings.ALLOWED_ORIGINS == ["http://a.example", "http://b.example"]
    assert settings.FRONTEND_URL == "https://app.example"
    assert settings.LOG_LEVEL == "DEBUG"
    assert settings.SMTP_PORT == 587  # Empty means the default.
    assert not settings.google_configured
    assert not settings.smtp_configured
    assert not settings.openai_configured
    json_list = Settings(
        DATABASE_URL="postgresql:///x",
        SECRET_KEY=GOOD_KEY,
        ALLOWED_ORIGINS='["http://c.example"]',
        _env_file=None,
    )
    assert json_list.ALLOWED_ORIGINS == ["http://c.example"]
    with pytest.raises(ValidationError):
        Settings(
            DATABASE_URL="postgresql:///x", SECRET_KEY=GOOD_KEY, ALLOWED_ORIGINS="*", _env_file=None
        )


# --- Database ---


def test_tests_use_the_test_database() -> None:
    assert engine.url.database == "feedbackhub_test"


def test_migrations_match_the_models() -> None:
    with engine.connect() as connection:
        context = MigrationContext.configure(connection, opts={"compare_type": True})
        assert compare_metadata(context, Base.metadata) == []
