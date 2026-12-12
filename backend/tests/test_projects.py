"""Projects and the public project page."""

import re
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, text

from app.database import Base, SessionLocal
from app.models import (
    Feedback,
    Form,
    FormAnswer,
    FormField,
    FormResponse,
    Review,
    SentimentAnalysis,
    Tag,
)
from app.schemas.project import ProjectCreate
from app.services import project_service
from tests.conftest import Account
from tests.helpers import API, create_project

PROJECTS = f"{API}/projects"
PUBLIC = f"{API}/public/projects"
PROJECT_KEYS = {
    "id",
    "name",
    "slug",
    "description",
    "logo_url",
    "is_public",
    "created_at",
    "updated_at",
}


def test_create_project(client: TestClient, alice: Account) -> None:
    response = client.post(PROJECTS, json={"name": "  My App  "}, headers=alice.headers)
    assert response.status_code == 201
    project = response.json()
    assert set(project) == PROJECT_KEYS
    assert project["name"] == "My App"
    assert project["slug"] == "my-app"
    assert project["is_public"] is False
    assert project["description"] is None
    assert project["created_at"].endswith("Z") or project["created_at"].endswith("+00:00")


def test_taken_slug_gets_a_suffix(client: TestClient, alice: Account) -> None:
    create_project(client, alice, name="My App")
    second = create_project(client, alice, name="My App!")
    assert re.fullmatch(r"my-app-[0-9a-f]{8}", second["slug"])


@pytest.mark.parametrize(
    ("name", "pattern"),
    [
        ("Café Ünïted", "cafe-united"),
        ("Sørensen & Łódź Straße", "sorensen-lodz-strasse"),
        ("Bob’s Shop", "bobs-shop"),
        ("日本語", r"project-[0-9a-f]{8}"),
        ("!!! 🎉", r"project-[0-9a-f]{8}"),
        ("---A__B---", "a-b"),
        ("x" * 100, "x{100}"),
    ],
)
def test_slug_generation(client: TestClient, alice: Account, name: str, pattern: str) -> None:
    slug = create_project(client, alice, name=name)["slug"]
    assert re.fullmatch(pattern, slug)
    assert len(slug) <= 150


def test_slugify_never_produces_invalid_slugs() -> None:
    for code in list(range(1, 0x3000)) + [0x1F389, 0xFF21]:
        slug = project_service.slugify(chr(code) * 100)
        assert re.fullmatch(r"([a-z0-9]+(-[a-z0-9]+)*)?", slug), hex(code)
        assert len(slug) <= 141


def test_simultaneous_creates_get_unique_slugs(alice: Account) -> None:
    def make(_: int) -> str:
        with SessionLocal() as db:
            return project_service.create_project(db, alice.id, ProjectCreate(name="Race")).slug

    with ThreadPoolExecutor(6) as pool:
        slugs = list(pool.map(make, range(12)))
    assert len(set(slugs)) == 12
    assert "race" in slugs


def test_slug_conflict_after_all_attempts(alice: Account, monkeypatch: pytest.MonkeyPatch) -> None:
    with SessionLocal() as db:
        project_service.create_project(db, alice.id, ProjectCreate(name="Same"))
    monkeypatch.setattr(project_service, "_slug_candidates", lambda name: iter(["same"] * 3))
    with SessionLocal() as db, pytest.raises(Exception) as caught:
        project_service.create_project(db, alice.id, ProjectCreate(name="Same"))
    assert getattr(caught.value, "status_code", None) == 409


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"name": ""},
        {"name": "   "},
        {"name": None},
        {"name": "x" * 101},
        {"name": "a\x00b"},
        {"name": "ok", "description": "\x00"},
        {"name": "ok", "is_public": None},
    ],
)
def test_create_validation(client: TestClient, alice: Account, body: dict[str, Any]) -> None:
    assert client.post(PROJECTS, json=body, headers=alice.headers).status_code == 422


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "data:image/png;base64,AA",
        "ftp://example.com/a",
        "//example.com/a",
        "example.com/a.png",
        "http://",
        "file:///etc/passwd",
        "https://example.com/" + "a" * 2048,
        5,
    ],
)
def test_logo_url_must_be_http(client: TestClient, alice: Account, url: object) -> None:
    response = client.post(PROJECTS, json={"name": "u", "logo_url": url}, headers=alice.headers)
    assert response.status_code == 422


def test_logo_url_accepted_and_normalized(client: TestClient, alice: Account) -> None:
    for url in (
        "http://example.com/a.png",
        "https://example.com/a.png?x=1",
        " HTTPS://Example.com/a ",
    ):
        project = create_project(client, alice, logo_url=url)
        assert project["logo_url"].startswith("http")
    assert create_project(client, alice, logo_url="")["logo_url"] is None


def test_partial_update(client: TestClient, alice: Account) -> None:
    project = create_project(client, alice, name="My App")
    url = f"{PROJECTS}/{project['id']}"

    updated = client.put(
        url,
        json={"description": " hi ", "logo_url": "https://example.com/l.png"},
        headers=alice.headers,
    ).json()
    assert updated["description"] == "hi"
    assert updated["name"] == "My App"
    assert updated["updated_at"] >= project["updated_at"]

    renamed = client.put(url, json={"name": "Renamed"}, headers=alice.headers).json()
    assert renamed["slug"] == "my-app"  # Renaming keeps the slug.
    assert renamed["description"] == "hi"

    assert client.put(url, json={}, headers=alice.headers).json() == renamed

    cleared = client.put(
        url, json={"description": None, "logo_url": None}, headers=alice.headers
    ).json()
    assert cleared["description"] is None and cleared["logo_url"] is None

    public = client.put(url, json={"is_public": True, "slug": "new-slug"}, headers=alice.headers)
    assert public.json()["is_public"] is True
    assert public.json()["slug"] == "new-slug"


@pytest.mark.parametrize(
    "body",
    [
        {"name": None},
        {"slug": None},
        {"is_public": None},
        {"name": " "},
        {"slug": ""},
        {"slug": "Upper"},
        {"slug": "a b"},
        {"slug": "-a"},
        {"slug": "a-"},
        {"slug": "a--b"},
        {"slug": "é"},
        {"slug": "a" * 151},
        {"logo_url": "javascript:1"},
    ],
)
def test_update_validation(client: TestClient, alice: Account, body: dict[str, Any]) -> None:
    project = create_project(client, alice)
    response = client.put(f"{PROJECTS}/{project['id']}", json=body, headers=alice.headers)
    assert response.status_code == 422


def test_taken_slug_returns_409_and_changes_nothing(
    client: TestClient, alice: Account, bob: Account
) -> None:
    mine = create_project(client, alice, name="Mine")
    create_project(client, bob, name="Theirs")
    url = f"{PROJECTS}/{mine['id']}"
    response = client.put(url, json={"slug": "theirs", "name": "Nope"}, headers=alice.headers)
    assert response.status_code == 409
    assert response.json()["code"] == "CONFLICT"
    assert client.get(url, headers=alice.headers).json()["name"] == "Mine"
    # Keeping your own slug is fine.
    assert client.put(url, json={"slug": "mine"}, headers=alice.headers).status_code == 200


def test_list_is_own_newest_first_and_paginated(
    client: TestClient, alice: Account, bob: Account
) -> None:
    ids = [create_project(client, alice, name=f"P{i}")["id"] for i in range(7)]
    create_project(client, bob, name="Bob's")
    first = client.get(f"{PROJECTS}?page_size=5", headers=alice.headers).json()
    second = client.get(f"{PROJECTS}?page=2&page_size=5", headers=alice.headers).json()
    assert set(first) == {"items", "total", "page", "page_size"}
    assert first["total"] == second["total"] == 7
    assert (first["page"], first["page_size"], second["page"]) == (1, 5, 2)
    listed = [item["id"] for item in first["items"] + second["items"]]
    assert listed == list(reversed(ids))
    assert client.get(f"{PROJECTS}?page_size=101", headers=alice.headers).status_code == 422
    assert client.get(f"{PROJECTS}?page=0", headers=alice.headers).status_code == 422


def test_defaults_page_size_20(client: TestClient, alice: Account) -> None:
    page = client.get(PROJECTS, headers=alice.headers).json()
    assert page == {"items": [], "total": 0, "page": 1, "page_size": 20}


@pytest.mark.parametrize("project_id", [0, -1, 2**31, 2**70])
def test_unknown_ids_are_404(client: TestClient, alice: Account, project_id: int) -> None:
    response = client.get(f"{PROJECTS}/{project_id}", headers=alice.headers)
    assert response.status_code in (404, 422)


def test_other_users_project_is_404(client: TestClient, alice: Account, bob: Account) -> None:
    project = create_project(client, alice)
    url = f"{PROJECTS}/{project['id']}"
    for method, body in (("GET", None), ("PUT", {"name": "x"}), ("DELETE", None)):
        response = client.request(method, url, json=body, headers=bob.headers)
        assert response.status_code == 404
        assert response.json() == {"detail": "Project not found", "code": "NOT_FOUND"}
    assert client.get(url, headers=alice.headers).json()["name"] == "Acme"


def _seed_everything(project_id: int) -> None:
    """Put a row in every table that belongs to a project."""
    now = datetime.now(UTC)
    with SessionLocal() as db:
        form = Form(project_id=project_id, title="Reviews", slug="reviewslug", purpose="review")
        inactive = Form(
            project_id=project_id,
            title="Hidden",
            slug="hiddenslug",
            purpose="survey",
            is_active=False,
        )
        db.add_all([form, inactive])
        db.flush()
        question = FormField(form_id=form.id, label="q", field_type="short_text", position=0)
        response = FormResponse(form_id=form.id, submitter_email="customer@secret.test")
        other_response = FormResponse(form_id=form.id)
        db.add_all([question, response, other_response])
        db.flush()
        feedback = Feedback(
            project_id=project_id,
            response_id=other_response.id,
            title="t",
            description="d",
            category="bug",
            submitter_email="customer@secret.test",
            tags=[Tag(project_id=project_id, name="t")],
        )
        db.add_all([FormAnswer(response_id=response.id, field_id=question.id, value="v"), feedback])
        db.flush()
        db.add(
            Feedback(
                project_id=project_id,
                title="m",
                description="d",
                category="bug",
                merged_into_id=feedback.id,
            )
        )
        reviews = [
            Review(
                project_id=project_id,
                rating=5,
                comment=f"c{i}",
                reviewer_name="Rae",
                status="approved",
                created_at=now - timedelta(days=i),
            )
            for i in range(55)
        ]
        reviews[0].response_id = response.id
        db.add_all([*reviews, Review(project_id=project_id, rating=1, comment="PENDINGX")])
        db.add(Review(project_id=project_id, rating=1, comment="REJECTEDX", status="rejected"))
        db.flush()
        db.add_all(
            [
                SentimentAnalysis(feedback_id=feedback.id),
                SentimentAnalysis(review_id=reviews[0].id),
                SentimentAnalysis(response_id=response.id),
            ]
        )
        db.commit()


def test_public_page(client: TestClient, alice: Account) -> None:
    project = create_project(
        client, alice, name="My App", description="About", logo_url="https://example.com/l.png"
    )
    _seed_everything(project["id"])

    private = client.get(f"{PUBLIC}/my-app")
    missing = client.get(f"{PUBLIC}/missing")
    assert private.status_code == missing.status_code == 404
    assert private.json() == missing.json()
    assert client.get(f"{PUBLIC}/a%00b").status_code == 404

    client.put(f"{PROJECTS}/{project['id']}", json={"is_public": True}, headers=alice.headers)
    response = client.get(f"{PUBLIC}/my-app")
    assert response.status_code == 200
    page = response.json()
    assert set(page) == {"name", "slug", "description", "logo_url", "forms", "reviews"}
    assert page["name"] == "My App" and page["description"] == "About"
    assert page["forms"] == [
        {"title": "Reviews", "description": None, "slug": "reviewslug", "purpose": "review"}
    ]
    assert all(
        set(review) == {"id", "rating", "comment", "reviewer_name", "created_at"}
        for review in page["reviews"]
    )
    # Approved only, newest 50.
    assert [review["comment"] for review in page["reviews"]] == [f"c{i}" for i in range(50)]
    assert "@" not in response.text
    for hidden in ("PENDINGX", "REJECTEDX", "Hidden", "user_id", "Alice"):
        assert hidden not in response.text


def test_delete_cascades_to_everything(client: TestClient, alice: Account) -> None:
    project = create_project(client, alice)
    _seed_everything(project["id"])
    project_tables = [
        table.name
        for table in Base.metadata.sorted_tables
        if table.name not in ("users", "projects", "refresh_tokens", "password_reset_tokens")
    ]

    def counts() -> dict[str, int]:
        with SessionLocal() as db:
            return {
                name: db.execute(text(f"SELECT count(*) FROM {name}")).scalar_one()
                for name in project_tables
            }

    assert all(counts().values())
    response = client.delete(f"{PROJECTS}/{project['id']}", headers=alice.headers)
    assert response.status_code == 204
    assert response.content == b""
    assert not any(counts().values())
    assert client.get(f"{PROJECTS}/{project['id']}", headers=alice.headers).status_code == 404
    assert client.delete(f"{PROJECTS}/{project['id']}", headers=alice.headers).status_code == 404


def test_get_owned_project_service(alice: Account, bob: Account, client: TestClient) -> None:
    project = create_project(client, alice)
    with SessionLocal() as db:
        assert project_service.get_owned_project(db, project["id"], alice.id).id == project["id"]
        with pytest.raises(Exception) as caught:
            project_service.get_owned_project(db, project["id"], bob.id)
        assert getattr(caught.value, "code", None) == "NOT_FOUND"
        assert db.scalar(select(func.count()).select_from(Form)) == 0
