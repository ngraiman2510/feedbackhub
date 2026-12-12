"""Forgot password, reset password, and the email they send."""

import re
import smtplib
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import func, select, update

from app.auth.jwt import hash_token
from app.config import settings
from app.database import SessionLocal
from app.models import PasswordResetToken, User
from app.services import auth_service, email_service
from tests.conftest import PASSWORD, Account, FakeSMTP, make_user

AUTH = "/api/v1/auth"
NEW_PASSWORD = "brand-new-password"
SAME_MESSAGE = {
    "message": "If an account exists for that email, we've sent a link to reset the password."
}


def forgot(client: TestClient, email: str) -> Any:
    return client.post(f"{AUTH}/forgot-password", json={"email": email})


def reset(client: TestClient, token: str, password: str = NEW_PASSWORD) -> Any:
    return client.post(f"{AUTH}/reset-password", json={"token": token, "password": password})


def login(client: TestClient, email: str, password: str = PASSWORD) -> Any:
    return client.post(f"{AUTH}/login", data={"username": email, "password": password})


def token_from(message: EmailMessage) -> str:
    body = message.get_body(("plain",))
    assert body is not None
    match = re.search(r"#token=([\w-]+)", body.get_content())
    assert match is not None
    return match.group(1)


def test_same_response_for_known_and_unknown_emails(
    client: TestClient, alice: Account, smtp: type[FakeSMTP]
) -> None:
    known = forgot(client, "Alice@Example.com")
    unknown = forgot(client, "nobody@example.com")
    assert known.status_code == unknown.status_code == 202
    assert known.content == unknown.content
    assert known.json() == SAME_MESSAGE
    assert [message["To"] for message in smtp.sent] == ["alice@example.com"]


def test_email_content_and_smtp_settings(
    client: TestClient, alice: Account, smtp: type[FakeSMTP]
) -> None:
    forgot(client, alice.email)
    (message,) = smtp.sent
    token = token_from(message)
    link = f"{settings.FRONTEND_URL}/reset-password#token={token}"
    plain = message.get_body(("plain",))
    html = message.get_body(("html",))
    assert plain is not None and html is not None
    assert link in plain.get_content()
    assert html.get_content().count(link) == 2
    assert message["From"] == "FeedbackHub <sender@example.com>"
    assert message["Subject"] == "Reset your FeedbackHub password"
    assert smtp.calls[:3] == [
        ("connect", "smtp.example.com", 587, 10),
        ("starttls", True),
        ("login", "sender@example.com"),
    ]
    with SessionLocal() as db:
        stored = db.scalars(select(PasswordResetToken.token)).all()
    assert stored == [hash_token(token)]


def test_reset_sets_password_verifies_and_ends_sessions(
    client: TestClient, alice: Account, smtp: type[FakeSMTP]
) -> None:
    session = login(client, alice.email).json()
    forgot(client, alice.email)
    token = token_from(smtp.sent[0])

    response = reset(client, token)
    assert response.status_code == 204
    assert (
        client.post(f"{AUTH}/refresh", json={"refresh_token": session["refresh_token"]}).status_code
        == 401
    )
    assert login(client, alice.email).status_code == 401
    assert login(client, alice.email, NEW_PASSWORD).status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(User.is_verified).where(User.id == alice.id)) is True


def test_used_token_fails(client: TestClient, alice: Account, smtp: type[FakeSMTP]) -> None:
    forgot(client, alice.email)
    token = token_from(smtp.sent[0])
    assert reset(client, token).status_code == 204
    again = reset(client, token, "another-password")
    assert again.status_code == 400
    assert again.json()["code"] == "INVALID_RESET_TOKEN"


def test_replaced_token_fails(client: TestClient, alice: Account, smtp: type[FakeSMTP]) -> None:
    forgot(client, alice.email)
    forgot(client, alice.email)
    first, second = (token_from(message) for message in smtp.sent)
    response = reset(client, first)
    assert response.status_code == 400
    assert response.json()["code"] == "INVALID_RESET_TOKEN"
    assert reset(client, second).status_code == 204


def test_expired_token_fails_with_the_same_error(
    client: TestClient, alice: Account, smtp: type[FakeSMTP]
) -> None:
    forgot(client, alice.email)
    token = token_from(smtp.sent[0])
    with SessionLocal() as db:
        db.execute(update(PasswordResetToken).values(expires_at=datetime.now(UTC)))
        db.commit()
    expired = reset(client, token)
    unknown = reset(client, "made-up-token")
    assert expired.status_code == unknown.status_code == 400
    assert expired.json() == unknown.json()


def test_token_lifetime_matches_setting(
    client: TestClient, alice: Account, smtp: type[FakeSMTP]
) -> None:
    before = datetime.now(UTC)
    forgot(client, alice.email)
    with SessionLocal() as db:
        expires_at = db.scalar(select(PasswordResetToken.expires_at))
    assert expires_at is not None
    lifetime = expires_at - before
    assert timedelta(minutes=29) < lifetime <= timedelta(minutes=30, seconds=5)


def test_other_tokens_cannot_reset(client: TestClient, alice: Account) -> None:
    tokens = login(client, alice.email).json()
    assert reset(client, tokens["access_token"]).status_code == 400
    assert reset(client, tokens["refresh_token"]).status_code == 400


def test_weak_new_password_is_rejected_and_token_still_works(
    client: TestClient, alice: Account, smtp: type[FakeSMTP]
) -> None:
    forgot(client, alice.email)
    token = token_from(smtp.sent[0])
    assert reset(client, token, "short").status_code == 422
    assert reset(client, token).status_code == 204


def test_reset_token_is_single_use_under_concurrency(
    client: TestClient, alice: Account, smtp: type[FakeSMTP]
) -> None:
    forgot(client, alice.email)
    token = token_from(smtp.sent[0])
    with ThreadPoolExecutor(4) as pool:
        codes = sorted(
            pool.map(lambda i: reset(client, token, f"password-{i}").status_code, range(4))
        )
    assert codes == [204, 400, 400, 400]


def test_three_emails_per_hour_then_silence(
    client: TestClient, alice: Account, smtp: type[FakeSMTP]
) -> None:
    responses = [forgot(client, alice.email) for _ in range(4)]
    assert all(response.json() == SAME_MESSAGE for response in responses)
    assert len(smtp.sent) == 3
    # The fourth request must not cancel the last link that was sent.
    assert reset(client, token_from(smtp.sent[-1])).status_code == 204

    with SessionLocal() as db:
        db.execute(update(PasswordResetToken).values(created_at=func.now() - timedelta(hours=2)))
        db.commit()
    forgot(client, alice.email)
    assert len(smtp.sent) == 4


def test_inactive_user_gets_no_email(client: TestClient, smtp: type[FakeSMTP]) -> None:
    make_user("off@example.com", is_active=False)
    assert forgot(client, "off@example.com").json() == SAME_MESSAGE
    assert smtp.sent == []


def test_google_only_user_can_add_a_password(client: TestClient, smtp: type[FakeSMTP]) -> None:
    make_user("google@example.com", password=None, oauth_provider="google", is_verified=True)
    forgot(client, "google@example.com")
    assert reset(client, token_from(smtp.sent[0])).status_code == 204
    assert login(client, "google@example.com", NEW_PASSWORD).status_code == 200


@pytest.mark.parametrize(
    "error",
    [
        smtplib.SMTPRecipientsRefused({"alice@example.com": (550, b"alice@example.com refused")}),
        smtplib.SMTPAuthenticationError(535, b"sender@example.com bad credentials"),
        OSError("connection refused to smtp.example.com"),
    ],
)
def test_smtp_failure_keeps_response_and_logs_nothing_private(
    client: TestClient,
    alice: Account,
    smtp: type[FakeSMTP],
    log_capture: pytest.LogCaptureFixture,
    monkeypatch: pytest.MonkeyPatch,
    error: Exception,
) -> None:
    links: list[str] = []
    build = email_service._build_reset_message

    def spy(recipient: str, link: str) -> EmailMessage:
        links.append(link)
        return build(recipient, link)

    monkeypatch.setattr(email_service, "_build_reset_message", spy)
    smtp.fail = error
    response = forgot(client, alice.email)

    assert response.status_code == 202
    assert response.json() == SAME_MESSAGE
    (link,) = links
    token = link.split("#token=")[1]
    logs = log_capture.text
    assert "Password reset email failed" in logs
    assert token not in logs
    assert link not in logs
    assert "alice@example.com" not in logs
    assert "smtp-test-password" not in logs


def test_smtp_not_configured_still_returns_202(
    client: TestClient,
    alice: Account,
    smtp: type[FakeSMTP],
    log_capture: pytest.LogCaptureFixture,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SMTP_PASSWORD", SecretStr(""))
    response = forgot(client, alice.email)
    assert response.status_code == 202
    assert response.json() == SAME_MESSAGE
    assert smtp.sent == []
    assert "SMTP is not configured" in log_capture.text
    # The direct call reports failure without raising.
    assert email_service.send_password_reset_email("a@example.com", "link") is False


def test_database_failure_in_background_is_logged_without_address(
    alice: Account,
    smtp: type[FakeSMTP],
    log_capture: pytest.LogCaptureFixture,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def broken(*_: object) -> None:
        raise RuntimeError("alice@example.com is in this message")

    monkeypatch.setattr(auth_service, "_create_reset_token", broken)
    auth_service.send_password_reset(alice.email)
    assert smtp.sent == []
    assert "Password reset request failed: RuntimeError" in log_capture.text
    assert "alice@example.com" not in log_capture.text


def test_email_rejects_header_injection_and_escapes_html(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(ValueError):
        email_service._build_reset_message("a@example.com\r\nBcc: evil@example.com", "link")
    monkeypatch.setattr(settings, "APP_NAME", "<b>X</b>")
    message = email_service._build_reset_message("a@example.com", "https://x/?a=1&b=2")
    html = message.get_body(("html",))
    assert html is not None
    content = html.get_content()
    assert "<b>X</b>" not in content
    assert "&lt;b&gt;X&lt;/b&gt;" in content
    assert "a=1&amp;b=2" in content
