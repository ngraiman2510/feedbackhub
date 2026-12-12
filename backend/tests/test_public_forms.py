"""The public form: reading it, submitting, validation, and the honeypot."""

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.database import SessionLocal
from app.models import (
    Feedback,
    FormAnswer,
    FormResponse,
    Review,
    SentimentAnalysis,
)
from app.rate_limit import limiter
from app.services import feedback_service, review_service, sentiment_service
from tests.conftest import Account, FakeOpenAI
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

THANKS = {"message": "Thank you! Your response has been sent."}
ROW_MODELS = (FormResponse, FormAnswer, Feedback, Review, SentimentAnalysis)


@pytest.fixture
def project(client: TestClient, alice: Account) -> dict[str, Any]:
    return create_project(client, alice, name="Acme", logo_url="https://example.com/logo.png")


@pytest.fixture
def feedback_form(client: TestClient, alice: Account, project: dict[str, Any]) -> dict[str, Any]:
    return create_form(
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


@pytest.fixture
def review_form(client: TestClient, alice: Account, project: dict[str, Any]) -> dict[str, Any]:
    return create_form(client, alice, project["id"], "review")


def row_counts() -> list[int]:
    return [count(model) for model in ROW_MODELS]


def raw_submit(client: TestClient, slug: str, body: dict[str, Any]) -> Any:
    """Send JSON exactly, including values a normal client would refuse to encode."""
    return client.post(
        f"{API}/public/forms/{slug}/responses",
        content=json.dumps(body),
        headers={"content-type": "application/json"},
    )


def test_public_form_shape(client: TestClient, feedback_form: dict[str, Any]) -> None:
    response = client.get(f"{API}/public/forms/{feedback_form['slug']}")
    assert response.status_code == 200
    form = response.json()
    assert set(form) == {
        "title",
        "description",
        "slug",
        "purpose",
        "project_name",
        "project_logo_url",
        "fields",
    }
    assert form["project_name"] == "Acme"
    assert form["project_logo_url"] == "https://example.com/logo.png"
    assert set(form["fields"][0]) == {
        "id",
        "label",
        "field_type",
        "options",
        "is_required",
        "system_key",
    }
    assert len(form["fields"]) == 6


def test_unknown_slugs_are_404(client: TestClient) -> None:
    for slug in ("nope", "a%00b", "%ED%A0%80"):
        response = client.get(f"{API}/public/forms/{slug}")
        assert response.status_code == 404
        assert response.json()["code"] == "NOT_FOUND"
    assert raw_submit(client, "a%00b", {"answers": []}).status_code == 404


def test_feedback_submission_creates_records_in_one_go(
    client: TestClient,
    project: dict[str, Any],
    feedback_form: dict[str, Any],
    openai_mock: FakeOpenAI,
) -> None:
    response = submit(
        client,
        feedback_form,
        {**FEEDBACK_VALUES, "title": "  Dark mode ", "Email": "", "Plan": "Pro", "NPS": 4},
        submitter_name=" Jo ",
        submitter_email="jo@example.com",
    )
    assert response.status_code == 201
    assert response.json() == THANKS
    sentiment_service._work_queue.join()
    with SessionLocal() as db:
        stored = db.scalars(select(FormResponse)).one()
        assert (stored.submitter_name, stored.submitter_email) == ("Jo", "jo@example.com")
        # The blank optional answer is left out.
        assert len(db.scalars(select(FormAnswer)).all()) == 5
        feedback = db.scalars(select(Feedback)).one()
        assert feedback.project_id == project["id"]
        assert feedback.response_id == stored.id
        assert (feedback.title, feedback.description, feedback.category) == (
            "Dark mode",
            "It crashes",
            "bug",
        )
        assert feedback.status == "new"
        assert (feedback.submitter_name, feedback.submitter_email) == ("Jo", "jo@example.com")
        analysis = db.scalars(select(SentimentAnalysis)).one()
        assert analysis.feedback_id == feedback.id
        assert analysis.status == "completed"
    assert len(openai_mock.requests) == 1


def test_review_submission_creates_pending_review(
    client: TestClient, review_form: dict[str, Any]
) -> None:
    assert (
        submit(
            client, review_form, {"rating": 4, "comment": "Nice"}, submitter_name="Rae"
        ).status_code
        == 201
    )
    with SessionLocal() as db:
        review = db.scalars(select(Review)).one()
        assert (review.rating, review.comment, review.reviewer_name, review.status) == (
            4,
            "Nice",
            "Rae",
            "pending",
        )
        analysis = db.scalars(select(SentimentAnalysis)).one()
        assert analysis.review_id == review.id
    assert count(Feedback) == 0


def test_survey_submission_analyzes_the_response(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    survey = create_form(
        client,
        alice,
        project["id"],
        "survey",
        [field("Q1", "long_text", True), field("Mail", "email")],
    )
    assert (
        submit(
            client, survey, {"Q1": "Fine", "Mail": "a@example.com"}, submitter_email=" "
        ).status_code
        == 201
    )
    with SessionLocal() as db:
        response = db.scalars(select(FormResponse)).one()
        assert response.submitter_email is None
        assert db.scalars(select(SentimentAnalysis)).one().response_id == response.id
    assert count(Feedback) == count(Review) == 0


def test_survey_without_text_queues_no_analysis(
    client: TestClient, alice: Account, project: dict[str, Any], openai_mock: FakeOpenAI
) -> None:
    survey = create_form(client, alice, project["id"], "survey", [field("Score", "rating", True)])
    assert submit(client, survey, {"Score": 3}).status_code == 201
    sentiment_service._work_queue.join()
    assert count(FormResponse) == 1
    assert count(SentimentAnalysis) == 0
    assert openai_mock.requests == []


@pytest.mark.parametrize(
    ("values", "problem"),
    [
        ({**REVIEW_VALUES, "rating": True}, "whole number"),
        ({**REVIEW_VALUES, "rating": "4"}, "whole number"),
        ({**REVIEW_VALUES, "rating": 4.5}, "whole number"),
        ({**REVIEW_VALUES, "rating": 6}, "whole number"),
        ({**REVIEW_VALUES, "rating": 0}, "whole number"),
        ({**REVIEW_VALUES, "comment": None}, "must be text"),
        ({"rating": 4}, "is required"),
        ({**REVIEW_VALUES, "comment": "   "}, "is required"),
        ({**REVIEW_VALUES, "comment": "x" * 5001}, "at most 5,000"),
        ({**REVIEW_VALUES, "comment": ["a"]}, "must be text"),
        ({**REVIEW_VALUES, "comment": "a\x00"}, "can't be saved"),
        ({**REVIEW_VALUES, "comment": "a\ud800"}, "can't be saved"),
    ],
)
def test_review_answer_validation(
    client: TestClient, review_form: dict[str, Any], values: dict[str, Any], problem: str
) -> None:
    from tests.helpers import answers_for

    before = row_counts()
    response = raw_submit(
        client, review_form["slug"], {"answers": answers_for(review_form, values)}
    )
    assert response.status_code == 400, response.text
    assert response.json()["code"] == "INVALID_ANSWER"
    assert problem in response.json()["detail"]
    assert row_counts() == before


def test_feedback_answer_validation(client: TestClient, feedback_form: dict[str, Any]) -> None:
    ids = {item["system_key"] or item["label"]: item["id"] for item in feedback_form["fields"]}
    base = [{"field_id": ids[key], "value": value} for key, value in FEEDBACK_VALUES.items()]
    cases = {
        "short text over 200": [{"field_id": ids["title"], "value": "x" * 201}, *base[1:]],
        "option not listed": [*base[:2], {"field_id": ids["category"], "value": "Feature"}],
        "bad email": [*base, {"field_id": ids["Email"], "value": "nope"}],
        "duplicate": [*base, base[0]],
        "duplicate with blank": [{"field_id": ids["title"], "value": ""}, *base],
        "unknown field": [*base, {"field_id": 10**9, "value": "x"}],
        "rating as text": [*base, {"field_id": ids["NPS"], "value": "five"}],
    }
    for name, answers in cases.items():
        response = raw_submit(client, feedback_form["slug"], {"answers": answers})
        assert response.status_code == 400, name
        assert response.json()["code"] == "INVALID_ANSWER", name
    detail = raw_submit(
        client, feedback_form["slug"], {"answers": cases["option not listed"]}
    ).json()
    assert '"Category"' in detail["detail"]
    assert count(FormResponse) == 0


@pytest.mark.parametrize(
    "body",
    [
        {"answers": [{"field_id": i, "value": ""} for i in range(51)]},
        {"answers": [], "submitter_email": "x"},
        {"answers": [], "submitter_name": "x" * 101},
        {"answers": [], "submitter_name": "a\ud800"},
        {"answers": [{"field_id": "1", "value": "x"}]},
        {},
    ],
)
def test_submission_shape_validation(
    client: TestClient, feedback_form: dict[str, Any], body: dict[str, Any]
) -> None:
    assert raw_submit(client, feedback_form["slug"], body).status_code == 422


def test_honeypot_returns_normal_response_and_stores_nothing(
    client: TestClient, feedback_form: dict[str, Any], openai_mock: FakeOpenAI
) -> None:
    real = submit(client, feedback_form, FEEDBACK_VALUES)
    sentiment_service._work_queue.join()
    before = row_counts()
    spam = submit(client, feedback_form, FEEDBACK_VALUES, website="http://spam.example")
    empty_spam = submit(client, feedback_form, {}, website="x")
    sentiment_service._work_queue.join()
    for response in (spam, empty_spam):
        assert response.status_code == real.status_code == 201
        assert response.content == real.content
    assert row_counts() == before
    assert len(openai_mock.requests) == 1
    # A blank honeypot is not spam.
    assert submit(client, feedback_form, FEEDBACK_VALUES, website="  ").status_code == 201
    assert count(FormResponse) == 2


@pytest.mark.parametrize(
    ("module", "name", "form_name"),
    [
        (feedback_service, "create_feedback_from_response", "feedback_form"),
        (review_service, "create_review_from_response", "review_form"),
        (sentiment_service, "queue_analysis", "feedback_form"),
    ],
)
def test_submission_is_one_transaction(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    module: Any,
    name: str,
    form_name: str,
    request: pytest.FixtureRequest,
) -> None:
    form = request.getfixturevalue(form_name)
    original = getattr(module, name)

    def fail_after(*args: Any, **kwargs: Any) -> Any:
        original(*args, **kwargs)
        raise RuntimeError("boom")

    monkeypatch.setattr(module, name, fail_after)
    values = FEEDBACK_VALUES if form["purpose"] == "feedback" else REVIEW_VALUES
    response = submit(client, form, values)
    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error", "code": "INTERNAL_ERROR"}
    assert row_counts() == [0] * len(ROW_MODELS)


def test_background_analysis_runs_after_commit(
    client: TestClient, feedback_form: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: list[bool] = []

    def check(analysis_ids: list[int]) -> None:
        with SessionLocal() as db:
            seen.extend(db.get(SentimentAnalysis, i) is not None for i in analysis_ids)

    monkeypatch.setattr(sentiment_service, "enqueue_analyses", check)
    assert submit(client, feedback_form, FEEDBACK_VALUES).status_code == 201
    assert seen == [True]


def test_failed_openai_call_never_affects_the_submission(
    client: TestClient, feedback_form: dict[str, Any], openai_mock: FakeOpenAI
) -> None:
    def explode(_: object) -> Any:
        raise RuntimeError("OpenAI is down")

    openai_mock.handler = explode
    response = submit(client, feedback_form, FEEDBACK_VALUES)
    assert response.status_code == 201
    assert response.json() == THANKS
    sentiment_service._work_queue.join()
    with SessionLocal() as db:
        assert db.scalars(select(Feedback)).one().title == "Export is broken"
        analysis = db.scalars(select(SentimentAnalysis)).one()
        assert analysis.status == "failed"


def test_submission_rate_limit_spans_all_forms(
    client: TestClient,
    feedback_form: dict[str, Any],
    review_form: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(limiter, "enabled", True)
    forms = [feedback_form, review_form]
    codes = [submit(client, forms[i % 2], {}, website="x").status_code for i in range(11)]
    assert codes == [201] * 10 + [429]
    limited = submit(client, review_form, REVIEW_VALUES)
    assert limited.status_code == 429
    assert limited.json()["code"] == "RATE_LIMITED"
    assert "retry-after" in limited.headers
    # Reading a form is not limited.
    assert client.get(f"{API}/public/forms/{review_form['slug']}").status_code == 200
