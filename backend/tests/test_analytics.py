"""Analytics against a small data set whose answers were worked out by hand."""

from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event
from sqlalchemy.orm import Session

from app.database import SessionLocal, engine
from app.models import Feedback, Form, FormResponse, Project, Review, SentimentAnalysis, Tag
from app.services import analytics_service
from tests.conftest import Account
from tests.helpers import API

RANGE = {"from": "2026-03-10", "to": "2026-03-12"}
EMPTY_SENTIMENT = {"positive": 0, "neutral": 0, "negative": 0, "pending": 0, "failed": 0}


def at(text: str) -> datetime:
    return datetime.fromisoformat(text).replace(tzinfo=UTC)


BEFORE = at("2026-03-09T23:59:59.999999")
FIRST = at("2026-03-10T00:00:00")
LAST = at("2026-03-12T23:59:59.999999")
AFTER = at("2026-03-13T00:00:00")


@dataclass
class Seed:
    project: int
    other: int
    empty: int
    forms: dict[str, int]


class Builder:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.slugs = 0

    def form(self, project: Project, title: str, purpose: str) -> Form:
        self.slugs += 1
        form = Form(project_id=project.id, title=title, purpose=purpose, slug=f"an-{self.slugs}")
        self.db.add(form)
        self.db.flush()
        return form

    def sentiment(self, value: str | None, **target: int) -> None:
        if value is None:
            return
        if value in ("positive", "neutral", "negative"):
            self.db.add(SentimentAnalysis(status="completed", label=value, **target))
        else:
            self.db.add(SentimentAnalysis(status=value, **target))

    def response(self, form: Form, when: datetime, sentiment: str | None = None) -> FormResponse:
        response = FormResponse(form_id=form.id, submitted_at=when)
        self.db.add(response)
        self.db.flush()
        self.sentiment(sentiment, response_id=response.id)
        return response

    def feedback(
        self,
        project: Project,
        when: datetime,
        category: str = "bug",
        sentiment: str | None = None,
        merged: Feedback | None = None,
        response: FormResponse | None = None,
    ) -> Feedback:
        item = Feedback(
            project_id=project.id,
            title="t",
            description="d",
            category=category,
            created_at=when,
            merged_into_id=merged.id if merged else None,
            response_id=response.id if response else None,
        )
        self.db.add(item)
        self.db.flush()
        self.sentiment(sentiment, feedback_id=item.id)
        return item

    def review(
        self,
        project: Project,
        when: datetime,
        rating: int,
        status: str = "pending",
        sentiment: str | None = None,
        response: FormResponse | None = None,
    ) -> None:
        item = Review(
            project_id=project.id,
            rating=rating,
            comment="c",
            status=status,
            created_at=when,
            response_id=response.id if response else None,
        )
        self.db.add(item)
        self.db.flush()
        self.sentiment(sentiment, review_id=item.id)


@pytest.fixture
def seed(alice: Account, bob: Account) -> Seed:
    with SessionLocal() as db:
        build = Builder(db)
        project, other, empty = (
            Project(user_id=alice.id, name=name, slug=f"an-{name}")
            for name in ("a", "other", "empty")
        )
        bobs = Project(user_id=bob.id, name="b", slug="an-b")
        db.add_all([project, other, empty, bobs])
        db.flush()
        feedback_form = build.form(project, "Feedback", "feedback")
        review_form = build.form(project, "Review", "review")
        survey_form = build.form(project, "Survey", "survey")
        zero_form = build.form(project, "Zero", "survey")
        db.add(Tag(project_id=project.id, name="t"))

        build.feedback(project, BEFORE, "feature", "positive")  # outside
        build.feedback(project, AFTER, "feature", "positive")  # outside
        main = build.feedback(
            project, FIRST, "bug", "positive", response=build.response(feedback_form, FIRST)
        )
        build.feedback(
            project, LAST, "bug", "negative", response=build.response(feedback_form, LAST)
        )
        build.feedback(project, LAST, "improvement", "pending")
        build.feedback(project, FIRST, "improvement", None)
        build.feedback(project, FIRST, "feature", "negative", merged=main)  # merged: excluded

        build.review(project, FIRST, 5, "approved", "positive", build.response(review_form, FIRST))
        build.review(project, LAST, 4, "pending", "neutral", build.response(review_form, LAST))
        build.review(project, LAST, 4, "pending", "failed")
        build.review(project, FIRST, 1, "rejected", "negative", build.response(review_form, FIRST))
        build.review(project, BEFORE, 1, "approved", "negative")
        build.review(project, AFTER, 1, "approved", "negative")

        build.response(survey_form, FIRST, "negative")
        build.response(survey_form, LAST, "neutral")
        build.response(survey_form, LAST, "failed")
        build.response(survey_form, LAST)
        build.response(survey_form, BEFORE, "positive")
        build.response(survey_form, AFTER, "positive")

        # Other projects must not leak in.
        build.feedback(other, FIRST, "feature", "positive")
        build.review(other, FIRST, 1, "approved", "negative")
        build.response(build.form(other, "O", "survey"), FIRST, "positive")
        build.feedback(bobs, FIRST, "feature", "positive")
        db.commit()
        return Seed(
            project.id,
            bobs.id,
            empty.id,
            {"F": feedback_form.id, "R": review_form.id, "S": survey_form.id, "Z": zero_form.id},
        )


def get(client: TestClient, owner: Account, project_id: int, endpoint: str, **query: str) -> Any:
    return client.get(
        f"{API}/projects/{project_id}/analytics/{endpoint}", params=query, headers=owner.headers
    )


@pytest.fixture(params=["UTC", "Pacific/Auckland", "America/Los_Angeles"])
def session_time_zone(request: pytest.FixtureRequest) -> Iterator[str]:
    """Run with a database session time zone other than UTC: results must not change."""
    zone: str = request.param

    def set_zone(dbapi_connection: Any, *_: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute(f"SET TIME ZONE '{zone}'")
        cursor.close()

    event.listen(engine, "checkout", set_zone)
    yield zone
    event.remove(engine, "checkout", set_zone)
    engine.dispose()  # Drop connections that still carry the zone.


def test_matches_hand_computed_values(
    client: TestClient, alice: Account, seed: Seed, session_time_zone: str
) -> None:
    summary = get(client, alice, seed.project, "summary", **RANGE).json()
    assert summary == {
        **RANGE,
        "feedback_count": 4,
        "review_count": 3,
        "response_count": 9,
        "average_rating": 4.33,
        "sentiment": {"positive": 2, "neutral": 2, "negative": 2, "pending": 1, "failed": 2},
    }
    trends = get(client, alice, seed.project, "trends", **RANGE).json()
    assert trends == {
        **RANGE,
        "points": [
            {"date": "2026-03-10", "feedback_count": 2, "positive": 2, "neutral": 0, "negative": 1},
            {"date": "2026-03-11", "feedback_count": 0, "positive": 0, "neutral": 0, "negative": 0},
            {"date": "2026-03-12", "feedback_count": 2, "positive": 0, "neutral": 2, "negative": 1},
        ],
    }
    categories = get(client, alice, seed.project, "categories", **RANGE).json()
    assert categories == {
        **RANGE,
        "items": [
            {"category": "bug", "count": 2},
            {"category": "improvement", "count": 2},
            {"category": "feature", "count": 0},
        ],
    }
    forms = get(client, alice, seed.project, "forms", **RANGE).json()
    assert forms == {
        **RANGE,
        "items": [
            {
                "form_id": seed.forms["S"],
                "title": "Survey",
                "purpose": "survey",
                "response_count": 4,
            },
            {
                "form_id": seed.forms["R"],
                "title": "Review",
                "purpose": "review",
                "response_count": 3,
            },
            {
                "form_id": seed.forms["F"],
                "title": "Feedback",
                "purpose": "feedback",
                "response_count": 2,
            },
            {"form_id": seed.forms["Z"], "title": "Zero", "purpose": "survey", "response_count": 0},
        ],
    }


def test_single_day_boundaries(client: TestClient, alice: Account, seed: Seed) -> None:
    day = {"from": "2026-03-13", "to": "2026-03-13"}
    summary = get(client, alice, seed.project, "summary", **day).json()
    assert summary["feedback_count"] == 1  # AFTER, at exactly midnight
    assert summary["review_count"] == 1
    day = {"from": "2026-03-09", "to": "2026-03-09"}
    assert get(client, alice, seed.project, "summary", **day).json()["feedback_count"] == 1


def test_empty_project(client: TestClient, alice: Account, seed: Seed) -> None:
    summary = get(client, alice, seed.empty, "summary", **RANGE).json()
    assert summary == {
        **RANGE,
        "feedback_count": 0,
        "review_count": 0,
        "response_count": 0,
        "average_rating": None,
        "sentiment": EMPTY_SENTIMENT,
    }
    assert get(client, alice, seed.empty, "forms", **RANGE).json()["items"] == []
    points = get(client, alice, seed.empty, "trends", **RANGE).json()["points"]
    assert [p["feedback_count"] for p in points] == [0, 0, 0]
    counts = [
        i["count"] for i in get(client, alice, seed.empty, "categories", **RANGE).json()["items"]
    ]
    assert counts == [0, 0, 0]


@pytest.mark.parametrize("endpoint", ["summary", "trends", "categories", "forms", "ratings"])
def test_ownership_and_date_validation(
    client: TestClient, alice: Account, seed: Seed, endpoint: str
) -> None:
    not_owned = get(client, alice, seed.other, endpoint, **RANGE)
    assert (not_owned.status_code, not_owned.json()["code"]) == (404, "NOT_FOUND")
    assert get(client, alice, 2**40, endpoint).status_code in (404, 422)
    assert client.get(f"{API}/projects/{seed.project}/analytics/{endpoint}").status_code == 401
    cases = [
        ({"from": "2026-03-12", "to": "2026-03-10"}, 400),
        ({"from": "2025-01-01", "to": "2026-01-02"}, 400),
        ({"from": "2025-01-01", "to": "2026-01-01"}, 200),  # exactly 366 days
        ({"from": "9999-12-30", "to": "9999-12-31"}, 400),
        ({"to": "0001-01-02"}, 400),
        ({"from": "nope"}, 422),
        ({"from": "2026-02-30"}, 422),
    ]
    for query, status in cases:
        response = get(client, alice, seed.project, endpoint, **query)
        assert response.status_code == status, query
        if status == 400:
            assert response.json()["code"] == "INVALID_DATE_RANGE"


def test_default_range_is_last_30_days(client: TestClient, alice: Account, seed: Seed) -> None:
    today = datetime.now(UTC).date()

    def span(**query: str) -> tuple[str, str, int]:
        body = get(client, alice, seed.project, "trends", **query).json()
        return body["from"], body["to"], len(body["points"])

    assert span() == (str(today - timedelta(days=29)), str(today), 30)
    assert span(**{"from": str(today - timedelta(days=4))}) == (
        str(today - timedelta(days=4)),
        str(today),
        5,
    )
    assert span(to="2026-03-12") == ("2026-02-11", "2026-03-12", 30)


def test_today_is_the_utc_date() -> None:
    class LateEvening(datetime):
        @classmethod
        def now(cls, tz: Any = None) -> "LateEvening":
            moment = datetime.fromisoformat("2026-03-10T23:30:00-04:00").astimezone(tz)
            return cls.fromtimestamp(moment.timestamp(), tz)

    with patch.object(analytics_service, "datetime", LateEvening):
        assert analytics_service.resolve_date_range(None, None).to_date == date(2026, 3, 11)


def test_merged_feedback_leaves_analytics_through_the_api(
    client: TestClient, alice: Account
) -> None:
    from tests.helpers import add_feedback, create_project

    project = create_project(client, alice)
    first = add_feedback(client, alice, project["id"], "a", category="bug")
    second = add_feedback(client, alice, project["id"], "b", category="bug")
    before = get(client, alice, project["id"], "summary").json()["feedback_count"]
    client.post(
        f"{API}/feedback/{first['id']}/merge",
        json={"target_id": second["id"]},
        headers=alice.headers,
    )
    assert before == 2
    assert get(client, alice, project["id"], "summary").json()["feedback_count"] == 1
    bug = get(client, alice, project["id"], "categories").json()["items"][0]
    assert bug == {"category": "bug", "count": 1}
    assert (
        sum(
            p["feedback_count"]
            for p in get(client, alice, project["id"], "trends").json()["points"]
        )
        == 1
    )


def test_query_count_does_not_grow(client: TestClient, alice: Account, seed: Seed) -> None:
    statements: list[str] = []

    def record(*args: Any) -> None:
        statements.append(args[2])

    def queries(project_id: int, endpoint: str) -> int:
        statements.clear()
        event.listen(engine, "before_cursor_execute", record)
        try:
            assert get(client, alice, project_id, endpoint, **RANGE).status_code == 200
        finally:
            event.remove(engine, "before_cursor_execute", record)
        return len(statements)

    for endpoint in ("summary", "trends", "categories", "forms", "ratings"):
        assert queries(seed.empty, endpoint) == queries(seed.project, endpoint)


# --- Ratings ---


def test_ratings_count_each_rating(client: TestClient, alice: Account, seed: Seed) -> None:
    ratings = get(client, alice, seed.project, "ratings", **RANGE).json()
    # In range and not rejected: 5, 4, 4. The rejected 1 is left out, as from the average.
    assert ratings == {
        **RANGE,
        "items": [
            {"rating": 5, "count": 1},
            {"rating": 4, "count": 2},
            {"rating": 3, "count": 0},
            {"rating": 2, "count": 0},
            {"rating": 1, "count": 0},
        ],
    }
    empty = get(client, alice, seed.empty, "ratings", **RANGE).json()["items"]
    assert [item["count"] for item in empty] == [0, 0, 0, 0, 0]


# --- Across all projects ---


def overview(client: TestClient, owner: Account, endpoint: str, **query: str) -> Any:
    return client.get(f"{API}/analytics/{endpoint}", params=query, headers=owner.headers)


def test_overview_adds_up_every_owned_project(
    client: TestClient, alice: Account, seed: Seed, session_time_zone: str
) -> None:
    # Alice's "a" plus "other"; Bob's project must not count.
    summary = overview(client, alice, "summary", **RANGE).json()
    assert summary == {
        **RANGE,
        "feedback_count": 5,
        "review_count": 4,
        "response_count": 10,
        "average_rating": 3.5,
        "sentiment": {"positive": 4, "neutral": 2, "negative": 3, "pending": 1, "failed": 2},
    }
    points = overview(client, alice, "trends", **RANGE).json()["points"]
    assert [(p["feedback_count"], p["positive"], p["negative"]) for p in points] == [
        (3, 4, 2),
        (0, 0, 0),
        (2, 0, 1),
    ]
    categories = overview(client, alice, "categories", **RANGE).json()["items"]
    assert categories == [
        {"category": "bug", "count": 2},
        {"category": "improvement", "count": 2},
        {"category": "feature", "count": 1},
    ]
    ratings = overview(client, alice, "ratings", **RANGE).json()["items"]
    assert [item["count"] for item in ratings] == [1, 2, 0, 0, 1]


def test_overview_projects_lists_busiest_first(
    client: TestClient, alice: Account, seed: Seed
) -> None:
    body = overview(client, alice, "projects", **RANGE).json()
    assert (body["total"], body["page"], body["page_size"]) == (3, 1, 20)
    assert body["items"] == [
        {
            "project_id": seed.project,
            "name": "a",
            "feedback_count": 4,
            "review_count": 3,
            "response_count": 9,
            "average_rating": 4.33,
            "sentiment": {"positive": 2, "neutral": 2, "negative": 2},
        },
        {
            "project_id": body["items"][1]["project_id"],
            "name": "other",
            "feedback_count": 1,
            "review_count": 1,
            "response_count": 1,
            "average_rating": 1.0,
            "sentiment": {"positive": 2, "neutral": 0, "negative": 1},
        },
        {
            "project_id": seed.empty,
            "name": "empty",
            "feedback_count": 0,
            "review_count": 0,
            "response_count": 0,
            "average_rating": None,
            "sentiment": {"positive": 0, "neutral": 0, "negative": 0},
        },
    ]
    second = overview(client, alice, "projects", page="2", page_size="2", **RANGE).json()
    assert [item["name"] for item in second["items"]] == ["empty"]
    assert second["total"] == 3


def test_overview_for_an_account_without_projects(client: TestClient, bob: Account) -> None:
    summary = overview(client, bob, "summary").json()
    assert (summary["feedback_count"], summary["average_rating"]) == (0, None)
    assert overview(client, bob, "projects").json()["items"] == []


@pytest.mark.parametrize("endpoint", ["summary", "trends", "categories", "ratings", "projects"])
def test_overview_needs_login_and_valid_dates(
    client: TestClient, alice: Account, endpoint: str
) -> None:
    assert client.get(f"{API}/analytics/{endpoint}").status_code == 401
    backwards = overview(client, alice, endpoint, **{"from": "2026-03-12", "to": "2026-03-10"})
    assert (backwards.status_code, backwards.json()["code"]) == (400, "INVALID_DATE_RANGE")
    assert overview(client, alice, endpoint, **{"from": "nope"}).status_code == 422


def test_overview_query_count_does_not_grow(
    client: TestClient, alice: Account, bob: Account, seed: Seed
) -> None:
    statements: list[str] = []

    def record(*args: Any) -> None:
        statements.append(args[2])

    def queries(owner: Account, endpoint: str) -> int:
        statements.clear()
        event.listen(engine, "before_cursor_execute", record)
        try:
            assert overview(client, owner, endpoint, **RANGE).status_code == 200
        finally:
            event.remove(engine, "before_cursor_execute", record)
        return len(statements)

    # Bob owns one project; Alice owns three with plenty in them.
    for endpoint in ("summary", "trends", "categories", "ratings", "projects"):
        assert queries(bob, endpoint) == queries(alice, endpoint)
