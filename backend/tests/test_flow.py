"""The PRP's walkthrough, end to end through the API only."""

from typing import Any

import httpx2
from fastapi.testclient import TestClient

from app.services import sentiment_service
from tests.conftest import FakeOpenAI, sentiment_reply
from tests.helpers import API, answers_for

PASSWORD = "correct horse battery"


def test_full_walkthrough(client: TestClient, openai_mock: FakeOpenAI) -> None:
    def classify(request: httpx2.Request) -> httpx2.Response:
        broken = b"broken" in request.content
        return sentiment_reply("negative", -0.7) if broken else sentiment_reply("positive", 0.8)

    openai_mock.handler = classify

    def account(email: str) -> dict[str, str]:
        assert (
            client.post(
                f"{API}/auth/register", json={"email": email, "password": PASSWORD}
            ).status_code
            == 201
        )
        tokens = client.post(
            f"{API}/auth/login", data={"username": email, "password": PASSWORD}
        ).json()
        return {"Authorization": f"Bearer {tokens['access_token']}"}

    owner, stranger = account("owner@example.com"), account("stranger@example.com")
    project = client.post(
        f"{API}/projects", json={"name": "Acme App", "is_public": True}, headers=owner
    ).json()
    pid = project["id"]

    def make_form(purpose: str, fields: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        body = {"title": f"{purpose} form", "purpose": purpose, "fields": fields or []}
        response = client.post(f"{API}/projects/{pid}/forms", json=body, headers=owner)
        assert response.status_code == 201
        created: dict[str, Any] = response.json()
        return created

    feedback_form = make_form("feedback")
    review_form = make_form("review")
    survey_form = make_form(
        "survey",
        [
            {"label": "How was it?", "field_type": "long_text", "is_required": True},
            {"label": "Email", "field_type": "email", "is_required": False},
        ],
    )

    for form in (feedback_form, review_form):
        for image_format in ("png", "svg"):
            qr = client.get(f"{API}/forms/{form['id']}/qr?format={image_format}", headers=owner)
            assert qr.status_code == 200 and "attachment" in qr.headers["content-disposition"]

    def send(form: dict[str, Any], values: dict[str, Any], **extra: Any) -> int:
        public = client.get(f"{API}/public/forms/{form['slug']}").json()
        body = {"answers": answers_for(public, values), **extra}
        return client.post(f"{API}/public/forms/{form['slug']}/responses", json=body).status_code

    assert (
        send(
            feedback_form,
            {"title": "Export is broken", "description": "Crashes every time", "category": "bug"},
            submitter_name="Secret Name",
            submitter_email="secret@example.com",
        )
        == 201
    )
    assert send(review_form, {"rating": 5, "comment": "Love it"}, submitter_name="Rae") == 201
    assert send(survey_form, {"How was it?": "Great", "Email": "secret@example.com"}) == 201
    sentiment_service._work_queue.join()
    assert len(openai_mock.requests) == 3
    assert not any("secret" in str(request).lower() for request in openai_mock.requests)

    inbox = client.get(f"{API}/projects/{pid}/feedback", headers=owner).json()
    assert inbox["total"] == 1
    assert inbox["items"][0]["sentiment"]["label"] == "negative"
    reviews = client.get(f"{API}/projects/{pid}/reviews", headers=owner).json()
    review = reviews["items"][0]
    assert review["status"] == "pending" and review["reviewer_name"] == "Rae"

    public_page = client.get(f"{API}/public/projects/{project['slug']}")
    assert len(public_page.json()["forms"]) == 3 and public_page.json()["reviews"] == []
    client.put(f"{API}/reviews/{review['id']}/status", json={"status": "approved"}, headers=owner)
    public_page = client.get(f"{API}/public/projects/{project['slug']}")
    assert len(public_page.json()["reviews"]) == 1
    assert "@" not in public_page.text

    summary = client.get(f"{API}/projects/{pid}/analytics/summary", headers=owner).json()
    assert (summary["feedback_count"], summary["review_count"], summary["response_count"]) == (
        1,
        1,
        3,
    )
    assert summary["average_rating"] == 5.0
    assert summary["sentiment"] == {
        "positive": 2,
        "neutral": 0,
        "negative": 1,
        "pending": 0,
        "failed": 0,
    }

    # Failed analysis, then a retry.
    openai_mock.handler = lambda _: httpx2.Response(500, json={"error": {"message": "x"}})
    manual = client.post(
        f"{API}/projects/{pid}/feedback",
        json={"title": "Dark mode", "category": "feature"},
        headers=owner,
    ).json()
    sentiment_service._work_queue.join()
    detail = client.get(f"{API}/feedback/{manual['id']}", headers=owner).json()
    assert detail["sentiment"]["status"] == "failed"
    openai_mock.handler = classify
    retry = client.post(f"{API}/projects/{pid}/sentiment/retry", headers=owner)
    assert retry.status_code == 202 and retry.json() == {"queued": 1}
    sentiment_service._work_queue.join()
    detail = client.get(f"{API}/feedback/{manual['id']}", headers=owner).json()
    assert detail["sentiment"]["status"] == "completed"

    # Merge, and the merged item leaves the inbox and analytics.
    target = inbox["items"][0]["id"]
    merged = client.post(
        f"{API}/feedback/{manual['id']}/merge", json={"target_id": target}, headers=owner
    )
    assert len(merged.json()["merged_items"]) == 1
    assert client.get(f"{API}/projects/{pid}/feedback", headers=owner).json()["total"] == 1
    summary = client.get(f"{API}/projects/{pid}/analytics/summary", headers=owner).json()
    assert summary["feedback_count"] == 1

    # The stranger sees none of it.
    for method, url in (
        ("GET", f"/projects/{pid}"),
        ("GET", f"/forms/{feedback_form['id']}/responses"),
        ("GET", f"/feedback/{target}"),
        ("DELETE", f"/projects/{pid}"),
    ):
        assert client.request(method, API + url, headers=stranger).status_code == 404

    # Deleting the form keeps the feedback; deleting the project removes it.
    assert client.delete(f"{API}/forms/{feedback_form['id']}", headers=owner).status_code == 204
    assert client.get(f"{API}/feedback/{target}", headers=owner).status_code == 200
    assert client.delete(f"{API}/projects/{pid}", headers=owner).status_code == 204
    assert client.get(f"{API}/feedback/{target}", headers=owner).status_code == 404
