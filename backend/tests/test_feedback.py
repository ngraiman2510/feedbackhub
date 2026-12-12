"""The feedback inbox, tags, merging, and review moderation."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update

from app.database import SessionLocal
from app.models import Feedback, Review, SentimentAnalysis, Tag
from app.services import review_service, sentiment_service
from tests.conftest import Account, FakeOpenAI
from tests.helpers import API, REVIEW_VALUES, add_feedback, create_form, create_project, submit

FEEDBACK_KEYS = {
    "id",
    "project_id",
    "title",
    "description",
    "category",
    "status",
    "tags",
    "submitter_name",
    "submitter_email",
    "merged_into_id",
    "merged_count",
    "sentiment",
    "created_at",
    "updated_at",
}


@pytest.fixture
def project(client: TestClient, alice: Account) -> dict[str, Any]:
    return create_project(client, alice)


def listing(client: TestClient, owner: Account, project_id: int, query: str = "") -> dict[str, Any]:
    response = client.get(f"{API}/projects/{project_id}/feedback{query}", headers=owner.headers)
    assert response.status_code == 200, response.text
    page: dict[str, Any] = response.json()
    return page


def titles(client: TestClient, owner: Account, project_id: int, query: str) -> list[str]:
    return sorted(item["title"] for item in listing(client, owner, project_id, query)["items"])


def merge(client: TestClient, owner: Account, source: int, target: int) -> Any:
    return client.post(
        f"{API}/feedback/{source}/merge", json={"target_id": target}, headers=owner.headers
    )


# --- Create ---


def test_add_feedback_by_hand(
    client: TestClient, alice: Account, project: dict[str, Any], openai_mock: FakeOpenAI
) -> None:
    item = add_feedback(
        client,
        alice,
        project["id"],
        "  Hello  ",
        category="bug",
        tags=["UX", " ux ", "Speed"],
        submitter_email="",
        submitter_name=" Jo ",
    )
    assert set(item) == FEEDBACK_KEYS
    assert item["title"] == "Hello"
    assert item["description"] == ""
    assert sorted(item["tags"]) == ["Speed", "UX"]
    assert item["submitter_name"] == "Jo"
    assert item["submitter_email"] is None
    assert item["status"] == "new"
    assert item["merged_count"] == 0
    assert item["sentiment"] == {"status": "pending", "label": None, "score": None}
    sentiment_service._work_queue.join()
    detail = client.get(f"{API}/feedback/{item['id']}", headers=alice.headers).json()
    assert detail["sentiment"] == {"status": "completed", "label": "positive", "score": 0.8}
    assert len(openai_mock.requests) == 1


def test_tags_are_reused_per_project_ignoring_case(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    add_feedback(client, alice, project["id"], tags=["UX"])
    second = add_feedback(client, alice, project["id"], tags=["uX"])
    assert second["tags"] == ["UX"]
    other = create_project(client, alice, name="Other")
    assert add_feedback(client, alice, other["id"], tags=["ux"])["tags"] == ["ux"]
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Tag)) == 2
    many = add_feedback(client, alice, project["id"], tags=[f"t{i}" for i in range(20)] + ["T1"])
    assert len(many["tags"]) == 20


@pytest.mark.parametrize(
    "body",
    [
        {"title": "  "},
        {"title": "x" * 201},
        {"title": "a\x00b"},
        {"description": "x" * 5001},
        {"tags": [""]},
        {"tags": ["x" * 51]},
        {"tags": [str(i) for i in range(21)]},
        {"submitter_email": "nope"},
        {"category": "zzz"},
        {"status": "done"},
    ],
)
def test_create_validation(
    client: TestClient, alice: Account, project: dict[str, Any], body: dict[str, Any]
) -> None:
    response = client.post(
        f"{API}/projects/{project['id']}/feedback",
        json={"title": "t", "category": "bug", **body},
        headers=alice.headers,
    )
    assert response.status_code == 422


def test_every_status_and_category_is_accepted(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    for status in ("new", "under_review", "planned", "in_progress", "shipped", "declined"):
        for category in ("feature", "bug", "improvement"):
            item = add_feedback(client, alice, project["id"], status=status, category=category)
            assert (item["status"], item["category"]) == (status, category)


# --- List and filters ---


def test_search_and_filters(
    client: TestClient, alice: Account, project: dict[str, Any], openai_mock: FakeOpenAI
) -> None:
    openai_mock.reply("neutral", 0.0)
    pid = project["id"]
    hello = add_feedback(client, alice, pid, "Hello", category="bug", tags=["UX"])
    add_feedback(
        client,
        alice,
        pid,
        "100% done_x",
        category="feature",
        description="back\\slash",
        tags=["ux"],
    )
    add_feedback(client, alice, pid, "Other", category="improvement", status="planned")

    assert titles(client, alice, pid, "?search=100%25") == ["100% done_x"]
    assert titles(client, alice, pid, "?search=_") == ["100% done_x"]
    assert titles(client, alice, pid, "?search=HELLO") == ["Hello"]
    assert titles(client, alice, pid, "?search=K%5CS") == ["100% done_x"]  # in the description
    assert titles(client, alice, pid, "?search=/") == []
    assert len(titles(client, alice, pid, "?search=%20")) == 3  # blank means no filter
    assert titles(client, alice, pid, "?status=planned") == ["Other"]
    assert titles(client, alice, pid, "?category=bug") == ["Hello"]
    assert titles(client, alice, pid, "?tag=%20UX") == ["100% done_x", "Hello"]
    assert titles(client, alice, pid, "?tag=none") == []

    sentiment_service._work_queue.join()
    with SessionLocal() as db:
        db.execute(
            update(SentimentAnalysis)
            .where(SentimentAnalysis.feedback_id == hello["id"])
            .values(status="completed", label="positive", score=0.5)
        )
        db.commit()
    assert titles(client, alice, pid, "?sentiment=positive") == ["Hello"]
    assert titles(
        client, alice, pid, "?sentiment=positive&tag=ux&status=new&category=bug&search=hel"
    ) == ["Hello"]
    assert titles(client, alice, pid, "?sentiment=negative") == []

    for bad in ("?search=%00", "?status=bad", "?sentiment=angry", "?page=0", "?page_size=101"):
        response = client.get(f"{API}/projects/{pid}/feedback{bad}", headers=alice.headers)
        assert response.status_code == 422, bad


def test_pagination_has_no_gaps_or_repeats(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    ids = [add_feedback(client, alice, project["id"], f"p{i}")["id"] for i in range(25)]
    seen: list[int] = []
    for page in (1, 2, 3):
        data = listing(client, alice, project["id"], f"?page={page}&page_size=10")
        assert data["total"] == 25
        seen += [item["id"] for item in data["items"]]
    assert seen == list(reversed(ids))


# --- Update ---


def test_partial_update_and_tags(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    item = add_feedback(
        client, alice, project["id"], "Hello", description="d", tags=["UX", "Speed"]
    )
    url = f"{API}/feedback/{item['id']}"

    planned = client.put(url, json={"status": "planned"}, headers=alice.headers).json()
    assert planned["status"] == "planned"
    assert planned["title"] == "Hello"
    assert len(planned["tags"]) == 2
    assert planned["merged_items"] == []
    assert planned["updated_at"] >= item["updated_at"]

    retagged = client.put(url, json={"tags": ["new", "SPEED"]}, headers=alice.headers).json()
    assert sorted(retagged["tags"]) == ["Speed", "new"]
    assert retagged["updated_at"] > planned["updated_at"]

    assert client.put(url, json={}, headers=alice.headers).json() == retagged

    cleared = client.put(url, json={"description": None, "tags": []}, headers=alice.headers).json()
    assert cleared["description"] == "" and cleared["tags"] == []

    edited = client.put(url, json={"title": "New", "category": "bug"}, headers=alice.headers).json()
    assert (edited["title"], edited["category"]) == ("New", "bug")

    for key in ("title", "category", "status", "tags"):
        assert client.put(url, json={key: None}, headers=alice.headers).status_code == 422


def test_delete_feedback(client: TestClient, alice: Account, project: dict[str, Any]) -> None:
    item = add_feedback(client, alice, project["id"])
    url = f"{API}/feedback/{item['id']}"
    response = client.delete(url, headers=alice.headers)
    assert response.status_code == 204 and response.content == b""
    assert client.get(url, headers=alice.headers).status_code == 404
    assert client.delete(url, headers=alice.headers).status_code == 404
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(SentimentAnalysis)) == 0


# --- Merge ---


def test_merge_rules(
    client: TestClient, alice: Account, bob: Account, project: dict[str, Any]
) -> None:
    pid = project["id"]
    x1, x2, x3, x4 = (
        add_feedback(client, alice, pid, f"m{i}", tags=["mm"])["id"] for i in range(4)
    )
    other_project = create_project(client, alice, name="Other")
    elsewhere = add_feedback(client, alice, other_project["id"])["id"]
    bobs = add_feedback(client, bob, create_project(client, bob, name="Bob")["id"])["id"]

    assert merge(client, alice, x1, x1).json()["code"] == "INVALID_MERGE"
    assert merge(client, alice, x1, elsewhere).json()["code"] == "INVALID_MERGE"
    assert merge(client, alice, x1, bobs).status_code == 404
    assert merge(client, alice, x1, 10**12).status_code == 404
    assert merge(client, bob, bobs, x1).status_code == 404

    first = merge(client, alice, x1, x2)
    assert first.status_code == 200
    assert first.json()["id"] == x2 and first.json()["merged_count"] == 1

    # Merging x2 moves x1 along with it.
    target = merge(client, alice, x2, x3).json()
    assert target["id"] == x3
    assert target["merged_count"] == 2
    assert [item["id"] for item in target["merged_items"]] == [x2, x1]  # newest first
    assert set(target["merged_items"][0]) == {"id", "title", "created_at"}
    assert client.get(f"{API}/feedback/{x1}", headers=alice.headers).json()["merged_into_id"] == x3

    # Already merged items can't be merged, or be a target.
    for source, dest in ((x1, x4), (x4, x1)):
        response = merge(client, alice, source, dest)
        assert response.status_code == 400 and response.json()["code"] == "INVALID_MERGE"

    # Merged items leave the list; the target shows the count.
    page = listing(client, alice, pid, "?tag=mm")
    assert [(item["id"], item["merged_count"]) for item in page["items"]] == [(x4, 0), (x3, 2)]
    assert page["total"] == 2

    # Deleting the target brings the merged items back.
    assert client.delete(f"{API}/feedback/{x3}", headers=alice.headers).status_code == 204
    assert (
        client.get(f"{API}/feedback/{x1}", headers=alice.headers).json()["merged_into_id"] is None
    )
    assert listing(client, alice, pid, "?tag=mm")["total"] == 3


def test_opposite_merges_at_once_never_make_loops(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    for _ in range(5):
        a, b = (add_feedback(client, alice, project["id"])["id"] for _ in range(2))
        with ThreadPoolExecutor(2) as pool:
            codes = sorted(
                pool.map(lambda pair: merge(client, alice, *pair).status_code, [(a, b), (b, a)])
            )
        assert codes == [200, 400]
        with SessionLocal() as db:
            links: dict[int, int | None] = dict(
                db.execute(
                    select(Feedback.id, Feedback.merged_into_id).where(Feedback.id.in_([a, b]))
                )
                .tuples()
                .all()
            )
        assert list(links.values()).count(None) == 1


# --- Reviews ---


def test_reviews_moderation_and_filters(
    client: TestClient, alice: Account, bob: Account, project: dict[str, Any]
) -> None:
    form = create_form(client, alice, project["id"], "review")
    assert (
        submit(client, form, {"rating": 4, "comment": "Nice"}, submitter_name="Rae").status_code
        == 201
    )
    assert submit(client, form, REVIEW_VALUES).status_code == 201
    sentiment_service._work_queue.join()
    with SessionLocal() as db:
        db.execute(
            update(SentimentAnalysis)
            .where(SentimentAnalysis.review_id == 1)
            .values(label="negative", score=-0.5)
        )
        db.commit()

    url = f"{API}/projects/{project['id']}/reviews"
    page = client.get(url, headers=alice.headers).json()
    assert page["total"] == 2
    newest = page["items"][0]
    assert set(newest) == {
        "id",
        "project_id",
        "rating",
        "comment",
        "reviewer_name",
        "status",
        "sentiment",
        "created_at",
    }
    assert newest["status"] == "pending"
    assert newest["sentiment"]["status"] == "completed"

    def ids(query: str) -> list[int]:
        return [
            item["id"] for item in client.get(url + query, headers=alice.headers).json()["items"]
        ]

    assert ids("?rating=4") == [1]
    assert ids("?sentiment=negative") == [1]
    assert ids("?sentiment=positive") == [2]
    assert ids("?status=approved") == []
    for bad in ("?rating=6", "?rating=0", "?status=x", "?sentiment=x"):
        assert client.get(url + bad, headers=alice.headers).status_code == 422

    status_url = f"{API}/reviews/1/status"
    for status in ("approved", "rejected", "pending", "approved"):
        response = client.put(status_url, json={"status": status}, headers=alice.headers)
        assert response.json()["status"] == status
    assert ids("?status=approved&rating=4&sentiment=negative") == [1]
    assert client.put(status_url, json={"status": "x"}, headers=alice.headers).status_code == 422
    assert (
        client.put(status_url, json={"status": "approved"}, headers=bob.headers).status_code == 404
    )
    assert client.delete(f"{API}/reviews/1", headers=bob.headers).status_code == 404

    assert client.delete(f"{API}/reviews/1", headers=alice.headers).status_code == 204
    assert client.delete(f"{API}/reviews/1", headers=alice.headers).status_code == 404
    assert ids("") == [2]


def test_approved_review_appears_publicly(
    client: TestClient, alice: Account, project: dict[str, Any]
) -> None:
    client.put(f"{API}/projects/{project['id']}", json={"is_public": True}, headers=alice.headers)
    form = create_form(client, alice, project["id"], "review")
    submit(client, form, REVIEW_VALUES, submitter_name="Rae", submitter_email="rae@example.com")
    public_url = f"{API}/public/projects/{project['slug']}"
    assert client.get(public_url).json()["reviews"] == []
    client.put(f"{API}/reviews/1/status", json={"status": "approved"}, headers=alice.headers)
    page = client.get(public_url)
    (review,) = page.json()["reviews"]
    assert (review["rating"], review["comment"], review["reviewer_name"]) == (5, "Love it", "Rae")
    assert "rae@example.com" not in page.text
    client.put(f"{API}/reviews/1/status", json={"status": "rejected"}, headers=alice.headers)
    assert client.get(public_url).json()["reviews"] == []


def test_list_approved_reviews_limits_to_newest_50(project: dict[str, Any]) -> None:
    now = datetime.now(UTC)
    with SessionLocal() as db:
        db.add_all(
            Review(
                project_id=project["id"],
                rating=5,
                comment=f"c{i}",
                status="approved",
                created_at=now + timedelta(minutes=i),
            )
            for i in range(60)
        )
        db.commit()
        top = review_service.list_approved_reviews(db, project["id"])
    assert [review.comment for review in top] == [f"c{i}" for i in range(59, 9, -1)]
