"""Small helpers for building test data through the API."""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.database import SessionLocal
from tests.conftest import Account

API = "/api/v1"


def create_project(client: TestClient, owner: Account, **body: Any) -> dict[str, Any]:
    """Create a project and return it."""
    response = client.post(f"{API}/projects", json={"name": "Acme", **body}, headers=owner.headers)
    assert response.status_code == 201, response.text
    created: dict[str, Any] = response.json()
    return created


def field(
    label: str, field_type: str = "short_text", required: bool = False, **extra: Any
) -> dict[str, Any]:
    """Build a FieldInput."""
    return {"label": label, "field_type": field_type, "is_required": required, **extra}


def create_form(
    client: TestClient,
    owner: Account,
    project_id: int,
    purpose: str = "feedback",
    fields: list[dict[str, Any]] | None = None,
    **body: Any,
) -> dict[str, Any]:
    """Create a form and return it."""
    if fields is None:
        fields = [field("Question", "long_text", True)] if purpose == "survey" else []
    response = client.post(
        f"{API}/projects/{project_id}/forms",
        json={"title": f"{purpose.title()} form", "purpose": purpose, "fields": fields, **body},
        headers=owner.headers,
    )
    assert response.status_code == 201, response.text
    created: dict[str, Any] = response.json()
    return created


def answers_for(form: dict[str, Any], values: dict[str, Any]) -> list[dict[str, Any]]:
    """Build answers from values keyed by system_key, or by label for other fields."""
    result = []
    for item in form["fields"]:
        key = item["system_key"] or item["label"]
        if key in values:
            result.append({"field_id": item["id"], "value": values[key]})
    return result


def submit(client: TestClient, form: dict[str, Any], values: dict[str, Any], **body: Any) -> Any:
    """Submit a public form."""
    return client.post(
        f"{API}/public/forms/{form['slug']}/responses",
        json={"answers": answers_for(form, values), **body},
    )


FEEDBACK_VALUES = {"title": "Export is broken", "description": "It crashes", "category": "bug"}
REVIEW_VALUES = {"rating": 5, "comment": "Love it"}


def add_feedback(
    client: TestClient, owner: Account, project_id: int, title: str = "Idea", **body: Any
) -> dict[str, Any]:
    """Add feedback by hand and return it."""
    response = client.post(
        f"{API}/projects/{project_id}/feedback",
        json={"title": title, "category": "feature", **body},
        headers=owner.headers,
    )
    assert response.status_code == 201, response.text
    created: dict[str, Any] = response.json()
    return created


def count(model: Any) -> int:
    """Count the rows of a model."""
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(model)) or 0
