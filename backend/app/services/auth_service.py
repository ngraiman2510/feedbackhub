"""Account, session, and password reset logic.

These functions block (database, bcrypt, SMTP), so async endpoints run them in a thread.

Anything that issues or revokes sessions first locks the user's row. Without that, a login or
refresh that is still in progress during a password reset could leave a session alive after it.
"""

import logging
import secrets
from datetime import UTC, datetime, timedelta

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.google import GoogleProfile, oauth_failed
from app.auth.jwt import create_access_token, create_refresh_token, decode_user_id, hash_token
from app.auth.passwords import hash_password, verify_password
from app.config import settings
from app.database import SessionLocal
from app.exceptions import BadRequestError, ConflictError, UnauthorizedError
from app.models import PasswordResetToken, RefreshToken, User
from app.schemas.auth import MAX_NAME_CHARS, ProfileUpdate, RegisterRequest, TokenResponse
from app.services import email_service

logger = logging.getLogger(__name__)

GOOGLE_PROVIDER = "google"
MAX_RESET_EMAILS_PER_HOUR = 3

_EMAIL_ADAPTER: TypeAdapter[str] = TypeAdapter(EmailStr)


def _normalize_email(value: str) -> str | None:
    """Return the email in the form it is stored in, or None if it is not a valid email."""
    try:
        return _EMAIL_ADAPTER.validate_python(value).lower()
    except ValidationError:
        return None


def _find_user(db: Session, email: str | None) -> User | None:
    """Return the user with this normalized email."""
    if email is None:
        return None
    return db.scalar(select(User).where(User.email == email))


def _lock_user(db: Session, user_id: int) -> User | None:
    """Lock the user's row until the transaction ends, and load its latest values."""
    return db.scalar(
        select(User)
        .where(User.id == user_id)
        # Still lets other requests insert rows that refer to this user.
        .with_for_update(key_share=True)
        .execution_options(populate_existing=True)
    )


def _issue_tokens(db: Session, user_id: int) -> TokenResponse:
    """Create a token pair and store the refresh token's hash, without committing."""
    refresh_token, expires_at = create_refresh_token(user_id)
    db.add(RefreshToken(user_id=user_id, token=hash_token(refresh_token), expires_at=expires_at))
    return TokenResponse(
        access_token=create_access_token(user_id),
        refresh_token=refresh_token,
    )


def _revoke_all_refresh_tokens(db: Session, user_id: int) -> None:
    """End every session of a user, without committing."""
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked.is_(False))
        .values(revoked=True)
    )


def register(db: Session, data: RegisterRequest) -> User:
    """Create an account with a password. Raises ConflictError if the email is taken."""
    email_taken = ConflictError("An account with this email already exists.")
    if _find_user(db, data.email) is not None:
        raise email_taken
    user = User(
        email=data.email,
        hashed_password=hash_password(data.password),
        full_name=data.full_name,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Someone registered the same email since the check above.
        db.rollback()
        raise email_taken from None
    db.refresh(user)
    return user


def login(db: Session, email: str, password: str) -> TokenResponse:
    """Check an email and password and start a session.

    Every failure raises the same UnauthorizedError after the same amount of password hashing,
    so neither shows whether the account exists.
    """
    invalid = UnauthorizedError("Incorrect email or password.")
    user = _find_user(db, _normalize_email(email))
    checked_hash = user.hashed_password if user else None
    if not verify_password(password, checked_hash) or user is None:
        raise invalid
    user = _lock_user(db, user.id)
    # The password may have been reset while it was being checked.
    if user is None or not user.is_active or user.hashed_password != checked_hash:
        raise invalid
    tokens = _issue_tokens(db, user.id)
    db.commit()
    return tokens


def refresh(db: Session, refresh_token: str) -> TokenResponse:
    """Exchange a refresh token for a new pair. Each token works once."""
    invalid = UnauthorizedError("Your session has expired. Please log in again.")
    user_id = decode_user_id(refresh_token, "refresh")
    user = _lock_user(db, user_id) if user_id is not None else None
    if user is None or not user.is_active:
        raise invalid
    # Conditional, so of two simultaneous requests with one token only the first succeeds.
    revoked_id = db.scalar(
        update(RefreshToken)
        .where(
            RefreshToken.token == hash_token(refresh_token),
            RefreshToken.user_id == user.id,
            RefreshToken.revoked.is_(False),
            RefreshToken.expires_at > datetime.now(UTC),
        )
        .values(revoked=True)
        .returning(RefreshToken.id)
    )
    if revoked_id is None:
        raise invalid
    tokens = _issue_tokens(db, user.id)
    db.commit()
    return tokens


def logout(db: Session, user_id: int, refresh_token: str | None) -> None:
    """Revoke a refresh token if it belongs to this user. Does nothing otherwise."""
    if not refresh_token:
        return
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.token == hash_token(refresh_token), RefreshToken.user_id == user_id)
        .values(revoked=True)
    )
    db.commit()


def update_profile(db: Session, user: User, data: ProfileUpdate) -> User:
    """Change the fields that were sent."""
    if "full_name" in data.model_fields_set:
        user.full_name = data.full_name
        db.commit()
        db.refresh(user)
    return user


def _clean_google_name(name: str | None) -> str | None:
    """Make a name from Google fit the column."""
    printable = "".join(char for char in name or "" if char.isprintable())
    return printable.strip()[:MAX_NAME_CHARS].strip() or None


def login_with_google(db: Session, profile: GoogleProfile) -> TokenResponse:
    """Start a session for a Google account, creating or linking a user by verified email."""
    email = _normalize_email(profile.email)
    if email is None:
        raise oauth_failed()
    full_name = _clean_google_name(profile.full_name)

    user = _find_user(db, email)
    if user is None:
        user = User(
            email=email, full_name=full_name, is_verified=True, oauth_provider=GOOGLE_PROVIDER
        )
        db.add(user)
        try:
            db.flush()
        except IntegrityError:
            # Someone created this account since the check above, so link to it instead.
            db.rollback()
            user = _find_user(db, email)

    user = _lock_user(db, user.id) if user is not None else None
    if user is None or not user.is_active:
        raise oauth_failed()
    if not user.is_verified:
        # Whoever set this password never proved they own the email, so end their access.
        user.hashed_password = None
        user.is_verified = True
        _revoke_all_refresh_tokens(db, user.id)
    user.oauth_provider = GOOGLE_PROVIDER
    user.full_name = user.full_name or full_name
    tokens = _issue_tokens(db, user.id)
    db.commit()
    return tokens


def _create_reset_token(db: Session, email: str) -> tuple[str, str] | None:
    """Create a reset token that replaces earlier ones, and commit it.

    Returns the stored address and the token, or None if no email should be sent.
    """
    user = _find_user(db, email)
    user = _lock_user(db, user.id) if user is not None else None
    if user is None or not user.is_active:
        return None
    recent = db.scalar(
        select(func.count())
        .select_from(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.created_at > func.now() - timedelta(hours=1),
        )
    )
    # Checked before cancelling, so that repeated requests can't disable the last link sent.
    if (recent or 0) >= MAX_RESET_EMAILS_PER_HOUR:
        return None
    _cancel_reset_tokens(db, user.id)
    token = secrets.token_urlsafe(32)
    lifetime = timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES)
    db.add(
        PasswordResetToken(
            user_id=user.id, token=hash_token(token), expires_at=datetime.now(UTC) + lifetime
        )
    )
    recipient = user.email
    db.commit()
    return recipient, token


def _cancel_reset_tokens(db: Session, user_id: int) -> None:
    """Mark a user's unused reset tokens as used. They are kept to count emails per hour."""
    db.execute(
        update(PasswordResetToken)
        .where(PasswordResetToken.user_id == user_id, PasswordResetToken.used_at.is_(None))
        .values(used_at=datetime.now(UTC))
    )


def send_password_reset(email: str) -> None:
    """Email a reset link if the account exists, is active, and is under the hourly limit.

    Runs as a background task with its own session, so the response can't show what happened.
    """
    if not settings.smtp_configured:
        logger.error("Password reset email not sent: SMTP is not configured")
        return
    try:
        with SessionLocal() as db:
            created = _create_reset_token(db, email)
    except Exception as exc:
        # Database errors can contain the address, so log only the type.
        logger.error("Password reset request failed: %s", type(exc).__name__)
        return
    if created is not None:
        recipient, token = created
        # The fragment is never sent to a server, which keeps the token out of access logs.
        link = f"{settings.FRONTEND_URL}/reset-password#token={token}"
        email_service.send_password_reset_email(recipient, link)


def reset_password(db: Session, token: str, password: str) -> None:
    """Set a new password with a reset token and end all sessions, in one transaction."""
    invalid = BadRequestError(
        "This reset link is invalid or has expired. Please request a new one.",
        "INVALID_RESET_TOKEN",
    )
    usable = (
        PasswordResetToken.token == hash_token(token),
        PasswordResetToken.used_at.is_(None),
        PasswordResetToken.expires_at > datetime.now(UTC),
    )
    user_id = db.scalar(select(PasswordResetToken.user_id).where(*usable))
    if user_id is None:
        raise invalid
    # Hash before locking, because it is slow.
    hashed_password = hash_password(password)
    user = _lock_user(db, user_id)
    if user is None or not user.is_active:
        raise invalid
    # Conditional, so of two simultaneous requests with one token only the first succeeds.
    used_id = db.scalar(
        update(PasswordResetToken)
        .where(*usable)
        .values(used_at=datetime.now(UTC))
        .returning(PasswordResetToken.id)
    )
    if used_id is None:
        raise invalid
    user.hashed_password = hashed_password
    user.is_verified = True
    _revoke_all_refresh_tokens(db, user.id)
    db.commit()
