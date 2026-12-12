"""The form builder, QR codes, and the owner's response list."""

import io
import json
from typing import Any

import pytest
import segno
from fastapi.testclient import TestClient
from sqlalchemy import event, select

from app.database import SessionLocal, engine
from app.models import Feedback, FormField, FormResponse, Review, SentimentAnalysis
from app.services import qr_service, sentiment_service
from tests.conftest import Account
from tests.helpers import (
    API,
    FEEDBACK_VALUES,
    REVIEW_VALUES,
    count,
    create_form,
    create_project,
    field,
    submit,
)

FORM_KEYS = {
    "id",
    "project_id",
    "title",
    "description",
    "slug",
    "purpose",
    "is_active",
    "public_url",
    "response_count",
    "fields",
    "created_at",
    "updated_at",
}


@pytest.fixture
def project(client: TestClient, alice: Account) -> dict[str, Any]:
    return create_project(client, alice)


def editable(fields: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Turn response fields into FieldInputs."""
    keys = ("id", "label", "field_type", "options", "is_required")
    return [{key: item[key] for key in keys} for item in fields]


def put_form(client: TestClient, owner: Account, form_id: int, **body: Any) -> Any:
    return client.put(f"{API}/forms/{form_id}", json=body, headers=owner.headers)


# --- Create ---


def test_feedback_form_starts_with_its_system_fields(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    form = create_form(
        client,
        alice,
        project["id"],
        "feedback",
        [
            field("Email", "email"),
            field("Plan", "multiple_choice", options=[" Free ", "Pro"]),
            field("NPS", "rating"),
        ],
        title="  Ideas & Bugs! ",
        description="  ",
    )
    assert set(form) == FORM_KEYS
    assert form["title"] == "Ideas & Bugs!"
    assert form["description"] is None
    assert form["public_url"] == f"http://localhost:3000/f/{form['slug']}"
    assert len(form["slug"]) == 16
    assert form["is_active"] is True
    assert form["response_count"] == 0
    assert [item["system_key"] for item in form["fields"]] == [
        "title",
        "description",
        "category",
        None,
        None,
        None,
    ]
    assert [item["position"] for item in form["fields"]] == list(range(6))
    assert all(item["is_required"] for item in form["fields"][:3])
    assert form["fields"][2]["options"] == ["feature", "bug", "improvement"]
    assert form["fields"][2]["field_type"] == "multiple_choice"
    assert form["fields"][4]["options"] == ["Free", "Pro"]
    assert form["fields"][3]["options"] is None


def test_review_and_survey_forms(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    review = create_form(client, alice, project["id"], "review")
    assert [(f["system_key"], f["field_type"]) for f in review["fields"]] == [
        ("rating", "rating"),
        ("comment", "long_text"),
    ]
    survey = create_form(
        client, alice, project["id"], "survey", [field("Q1", "long_text", True), field("Q2")]
    )
    assert [f["system_key"] for f in survey["fields"]] == [None, None]


@pytest.mark.parametrize(
    ("body", "status", "code"),
    [
        ({"title": "s", "purpose": "survey", "fields": []}, 400, "INVALID_FIELDS"),
        (
            {"title": "s", "purpose": "feedback", "fields": [field(str(i)) for i in range(48)]},
            400,
            "INVALID_FIELDS",
        ),
        (
            {"title": "s", "purpose": "survey", "fields": [field(str(i)) for i in range(51)]},
            422,
            None,
        ),
        ({"title": " ", "purpose": "survey", "fields": [field("q")]}, 422, None),
        ({"title": "s", "purpose": "poll", "fields": [field("q")]}, 422, None),
        ({"title": "s", "purpose": "survey", "fields": [field("q", "date")]}, 422, None),
        (
            {
                "title": "s",
                "purpose": "survey",
                "fields": [field("q", "multiple_choice", options=["a"])],
            },
            422,
            None,
        ),
        (
            {
                "title": "s",
                "purpose": "survey",
                "fields": [field("q", "multiple_choice", options=[str(i) for i in range(21)])],
            },
            422,
            None,
        ),
        (
            {
                "title": "s",
                "purpose": "survey",
                "fields": [field("q", "multiple_choice", options=["a", "a "])],
            },
            422,
            None,
        ),
        (
            {
                "title": "s",
                "purpose": "survey",
                "fields": [field("q", "multiple_choice", options=["a", "x" * 101])],
            },
            422,
            None,
        ),
        (
            {"title": "s", "purpose": "survey", "fields": [field("q", options=["a", "b"])]},
            422,
            None,
        ),
        ({"title": "a\x00b", "purpose": "survey", "fields": [field("q")]}, 422, None),
        ({"title": "a\ud800", "purpose": "survey", "fields": [field("q")]}, 422, None),
        ({"title": "x" * 201, "purpose": "survey", "fields": [field("q")]}, 422, None),
        ({"title": "s", "purpose": "survey", "fields": [field("x" * 256)]}, 422, None),
    ],
)
def test_create_validation(
    client: TestClient,
    alice: Account,
    project: dict[str, Any],
    body: dict[str, Any],
    status: int,
    code: str | None,
) -> None:
    response = client.post(
        f"{API}/projects/{project['id']}/forms",
        content=json.dumps(body),  # Escapes lone surrogates, which a JSON body can carry.
        headers={**alice.headers, "content-type": "application/json"},
    )
    assert response.status_code == status, response.text
    if code:
        assert response.json()["code"] == code


def test_list_forms_with_counts(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    feedback = create_form(client, alice, project["id"], "feedback")
    review = create_form(client, alice, project["id"], "review")
    survey = create_form(client, alice, project["id"], "survey")
    for _ in range(2):
        assert submit(client, review, REVIEW_VALUES).status_code == 201

    page = client.get(
        f"{API}/projects/{project['id']}/forms?page_size=2", headers=alice.headers
    ).json()
    assert page["total"] == 3
    assert [item["id"] for item in page["items"]] == [survey["id"], review["id"]]
    assert "fields" not in page["items"][0]
    assert page["items"][1]["response_count"] == 2
    rest = client.get(
        f"{API}/projects/{project['id']}/forms?page=2&page_size=2", headers=alice.headers
    )
    assert [item["id"] for item in rest.json()["items"]] == [feedback["id"]]

    detail = client.get(f"{API}/forms/{review['id']}", headers=alice.headers).json()
    assert detail["response_count"] == 2
    assert detail == {**detail, "fields": review["fields"]}


# --- Update ---


def test_partial_update_keeps_the_rest(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    form = create_form(client, alice, project["id"], "feedback")
    updated = put_form(client, alice, form["id"], description="Hi").json()
    assert updated["title"] == form["title"]
    assert updated["description"] == "Hi"
    assert updated["fields"] == form["fields"]
    assert put_form(client, alice, form["id"], description=None).json()["description"] is None
    for body in ({"title": None}, {"fields": None}, {"is_active": None}):
        assert put_form(client, alice, form["id"], **body).status_code == 422


def test_system_fields_can_only_be_relabeled(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    form = create_form(client, alice, project["id"], "feedback")
    current = editable(form["fields"])
    attempts = [
        current[1:],  # removed
        [{**current[0], "field_type": "long_text"}, *current[1:]],
        [{**current[0], "is_required": False}, *current[1:]],
        [*current[:2], {**current[2], "options": ["feature", "bug"]}],
    ]
    for fields in attempts:
        response = put_form(client, alice, form["id"], fields=fields)
        assert response.status_code == 400
        assert response.json()["code"] == "SYSTEM_FIELD"

    relabeled = put_form(
        client,
        alice,
        form["id"],
        fields=[current[2], {**current[0], "label": "Headline"}, current[1]],
    )
    assert relabeled.status_code == 200
    assert [f["label"] for f in relabeled.json()["fields"]] == [
        "Category",
        "Headline",
        "Description",
    ]


def test_editing_a_form_keeps_earlier_answers(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    form = create_form(
        client,
        alice,
        project["id"],
        "feedback",
        [
            field("Email", "email"),
            field("Plan", "multiple_choice", options=["Free", "Pro"]),
            field("NPS", "rating"),
        ],
    )
    ids = [item["id"] for item in form["fields"]]
    assert submit(client, form, {**FEEDBACK_VALUES, "Plan": "Pro", "NPS": 5}).status_code == 201
    current = editable(form["fields"])

    # A field with answers can't change type, and a failed edit changes nothing.
    conflict = put_form(
        client,
        alice,
        form["id"],
        title="Nope",
        fields=[*current[:5], {**current[5], "field_type": "short_text"}],
    )
    assert conflict.status_code == 409
    assert conflict.json()["code"] == "FIELD_HAS_ANSWERS"
    assert (
        client.get(f"{API}/forms/{form['id']}", headers=alice.headers).json()["title"]
        == form["title"]
    )

    # Bad ids.
    foreign = put_form(client, alice, form["id"], fields=[*current, {**current[3], "id": 10**9}])
    assert foreign.json()["code"] == "INVALID_FIELDS"
    duplicate = put_form(client, alice, form["id"], fields=[*current, current[3]])
    assert duplicate.json()["code"] == "INVALID_FIELDS"

    # Drop Email (no answers: deleted) and Plan (answered: archived), reorder, relabel, add.
    new_fields = [
        current[5],
        {**current[2], "label": "Kind"},
        current[0],
        current[1],
        field("Extra"),
    ]
    response = put_form(client, alice, form["id"], fields=new_fields)
    assert response.status_code == 200
    updated = response.json()
    assert [f["label"] for f in updated["fields"]] == [
        "NPS",
        "Kind",
        "Title",
        "Description",
        "Extra",
    ]
    assert [f["position"] for f in updated["fields"]] == [0, 1, 2, 3, 4]
    assert updated["updated_at"] > form["updated_at"]
    with SessionLocal() as db:
        assert db.get(FormField, ids[3]) is None
        plan = db.get(FormField, ids[4])
        assert plan is not None and plan.is_archived

    # The archived field can't come back by id, and can't be answered.
    again = put_form(client, alice, form["id"], fields=[*new_fields[:4], current[4]])
    assert again.json()["code"] == "INVALID_FIELDS"
    archived_answer = client.post(
        f"{API}/public/forms/{form['slug']}/responses",
        json={"answers": [{"field_id": ids[4], "value": "Pro"}]},
    )
    assert archived_answer.json()["code"] == "INVALID_ANSWER"

    # The earlier answer is still shown, under the field's label, after active fields.
    responses = client.get(f"{API}/forms/{form['id']}/responses", headers=alice.headers).json()
    answers = [(a["label"], a["value"]) for a in responses["items"][0]["answers"]]
    assert answers == [
        ("NPS", 5),
        ("Kind", "bug"),
        ("Title", "Export is broken"),
        ("Description", "It crashes"),
        ("Plan", "Pro"),
    ]

    # A field without answers can change type.
    fields_now = editable(updated["fields"])
    changed = put_form(
        client,
        alice,
        form["id"],
        fields=[
            *fields_now[:4],
            {**fields_now[4], "field_type": "multiple_choice", "options": ["a", "b"]},
        ],
    )
    assert changed.status_code == 200
    assert changed.json()["fields"][4]["options"] == ["a", "b"]


def test_survey_cannot_be_emptied(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    survey = create_form(client, alice, project["id"], "survey")
    response = put_form(client, alice, survey["id"], fields=[])
    assert response.json()["code"] == "INVALID_FIELDS"


def test_deactivated_form_is_hidden_from_the_public(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    form = create_form(client, alice, project["id"], "review")
    assert put_form(client, alice, form["id"], is_active=False).json()["is_active"] is False
    assert client.get(f"{API}/public/forms/{form['slug']}").status_code == 404
    assert submit(client, form, REVIEW_VALUES).status_code == 404
    assert submit(client, form, {}, website="spam").status_code == 404
    assert put_form(client, alice, form["id"], is_active=True).status_code == 200
    assert client.get(f"{API}/public/forms/{form['slug']}").status_code == 200


# --- Delete ---


def test_deleting_a_form_keeps_its_feedback_and_reviews(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    feedback_form = create_form(client, alice, project["id"], "feedback")
    review_form = create_form(client, alice, project["id"], "review")
    assert submit(client, feedback_form, FEEDBACK_VALUES).status_code == 201
    assert submit(client, review_form, REVIEW_VALUES).status_code == 201

    for form in (feedback_form, review_form):
        response = client.delete(f"{API}/forms/{form['id']}", headers=alice.headers)
        assert response.status_code == 204
        assert client.get(f"{API}/forms/{form['id']}", headers=alice.headers).status_code == 404

    assert count(FormResponse) == 0
    assert count(Feedback) == count(Review) == 1
    with SessionLocal() as db:
        feedback = db.scalars(select(Feedback)).one()
        review = db.scalars(select(Review)).one()
        assert feedback.response_id is None and review.response_id is None
        # Their sentiment stays with them.
        assert db.scalar(
            select(SentimentAnalysis).where(SentimentAnalysis.feedback_id == feedback.id)
        )
    listed = client.get(f"{API}/projects/{project['id']}/feedback", headers=alice.headers).json()
    assert listed["total"] == 1


# --- QR codes ---


@pytest.mark.parametrize(
    ("image_format", "media_type"), [("png", "image/png"), ("svg", "image/svg+xml")]
)
def test_qr_code_encodes_the_public_link(
    client: TestClient,
    alice: Account,
    project: dict[str, Any],
    image_format: str,
    media_type: str,
) -> None:
    form = create_form(client, alice, project["id"], "feedback", title="Ideas & Bugs!")
    response = client.get(
        f"{API}/forms/{form['id']}/qr?format={image_format}", headers=alice.headers
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith(media_type)
    assert response.headers["content-disposition"] == (
        f'attachment; filename="ideas-bugs-qr.{image_format}"'
    )
    assert response.headers["cache-control"] == "private, no-store"
    # Same settings, same URL, same image: the code holds exactly the public link.
    expected = qr_service.generate_qr(form["public_url"], form["title"], image_format)  # type: ignore[arg-type]
    assert response.content == expected.content


def test_qr_code_settings() -> None:
    code = segno.make("http://localhost:3000/f/abc", error="q", micro=False)
    assert code.error in ("Q", "H")
    image = qr_service.generate_qr("http://localhost:3000/f/abc", "Опрос", "png")
    assert image.filename == "form-qr.png"
    assert image.content.startswith(b"\x89PNG")
    svg = qr_service.generate_qr("http://localhost:3000/f/abc", "x", "svg").content
    assert b"<svg" in svg and b'fill="#fff"' in svg  # An opaque light background.
    assert qr_service.ERROR_CORRECTION in ("m", "q", "h")
    assert qr_service.QUIET_ZONE >= 4
    # The default format is PNG.
    buffer = io.BytesIO(image.content)
    assert buffer.read(4) == b"\x89PNG"


def test_qr_rejects_unknown_format(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    form = create_form(client, alice, project["id"], "review")
    assert (
        client.get(f"{API}/forms/{form['id']}/qr?format=gif", headers=alice.headers).status_code
        == 422
    )
    default = client.get(f"{API}/forms/{form['id']}/qr", headers=alice.headers)
    assert default.headers["content-type"] == "image/png"


# --- Responses ---


def test_response_list(client: TestClient, alice: Account, project: dict[str, Any]) -> None:
    form = create_form(client, alice, project["id"], "feedback")
    assert (
        submit(
            client, form, FEEDBACK_VALUES, submitter_name=" Jo ", submitter_email="jo@example.com"
        ).status_code
        == 201
    )
    page = client.get(f"{API}/forms/{form['id']}/responses", headers=alice.headers).json()
    assert page["total"] == 1
    item = page["items"][0]
    assert set(item) == {
        "id",
        "submitter_name",
        "submitter_email",
        "submitted_at",
        "sentiment",
        "answers",
    }
    assert item["submitter_name"] == "Jo"
    assert item["submitter_email"] == "jo@example.com"
    assert set(item["answers"][0]) == {"field_id", "label", "field_type", "value"}
    assert item["sentiment"]["status"] in ("pending", "completed")


def test_response_sentiment_comes_from_feedback_review_or_response(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    forms: dict[str, tuple[dict[str, Any], dict[str, Any]]] = {
        "feedback": (create_form(client, alice, project["id"], "feedback"), FEEDBACK_VALUES),
        "review": (create_form(client, alice, project["id"], "review"), REVIEW_VALUES),
        "survey": (create_form(client, alice, project["id"], "survey"), {"Question": "Fine"}),
    }
    for form, values in forms.values():
        assert submit(client, form, values).status_code == 201
    sentiment_service._work_queue.join()
    for form, _ in forms.values():
        item = client.get(f"{API}/forms/{form['id']}/responses", headers=alice.headers).json()[
            "items"
        ][0]
        assert item["sentiment"] == {"status": "completed", "label": "positive", "score": 0.8}


def test_list_queries_do_not_grow_with_rows(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    form = create_form(client, alice, project["id"], "feedback")
    statements: list[str] = []

    def record(*args: Any) -> None:
        statements.append(args[2])

    def queries(url: str) -> int:
        sentiment_service._work_queue.join()  # Workers share the engine.
        statements.clear()
        event.listen(engine, "before_cursor_execute", record)
        try:
            assert client.get(url, headers=alice.headers).status_code == 200
        finally:
            event.remove(engine, "before_cursor_execute", record)
        return len(statements)

    submit(client, form, FEEDBACK_VALUES)
    one = queries(f"{API}/forms/{form['id']}/responses")
    forms_one = queries(f"{API}/projects/{project['id']}/forms")
    for _ in range(5):
        submit(client, form, FEEDBACK_VALUES)
    create_form(client, alice, project["id"], "review")
    assert queries(f"{API}/forms/{form['id']}/responses") == one
    assert queries(f"{API}/projects/{project['id']}/forms") == forms_one
