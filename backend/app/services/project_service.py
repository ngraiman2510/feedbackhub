"""Project logic. Owned by the Projects module."""

import re
import secrets
import unicodedata
from collections.abc import Iterator

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.exceptions import ConflictError, NotFoundError
from app.models import Project
from app.pagination import paginate
from app.schemas.common import PageParams
from app.schemas.project import (
    SLUG_MAX_LENGTH,
    ProjectCreate,
    ProjectUpdate,
    PublicFormLink,
    PublicProjectResponse,
    PublicReview,
)

PUBLIC_REVIEW_LIMIT = 50

_SLUG_ATTEMPTS = 5
_SUFFIX_BYTES = 4
# Leaves room for a hyphen and the suffix, which has two hex digits per byte.
_SLUG_BASE_LENGTH = SLUG_MAX_LENGTH - 1 - 2 * _SUFFIX_BYTES
_FALLBACK_SLUG = "project"
# Latin letters that Unicode does not split into a base letter and an accent.
# Apostrophes are dropped, so "Bob's" becomes "bobs" and not "bob-s".
_TRANSLITERATION = str.maketrans(
    {
        "æ": "ae",
        "œ": "oe",
        "ø": "o",
        "ł": "l",
        "đ": "d",
        "ð": "d",
        "þ": "th",
        "ı": "i",
        "'": "",
        "’": "",
    }
)


def get_owned_project(db: Session, project_id: int, user_id: int) -> Project:
    """Return the user's project.

    Raises NotFoundError if it does not exist or belongs to someone else.
    """
    project = db.scalar(select(Project).where(Project.id == project_id, Project.user_id == user_id))
    if project is None:
        raise NotFoundError("Project")
    return project


def slugify(name: str) -> str:
    """Turn a name into a slug base. Returns "" if it has no Latin letters or digits."""
    text = unicodedata.normalize("NFKD", name).casefold()
    text = "".join(char for char in text if not unicodedata.combining(char))
    text = re.sub(r"[^a-z0-9]+", "-", text.translate(_TRANSLITERATION))
    return text.strip("-")[:_SLUG_BASE_LENGTH].rstrip("-")


def _slug_candidates(name: str) -> Iterator[str]:
    """Yield the plain slug first, if the name gives one, then randomly suffixed ones."""
    base = slugify(name)
    if base:
        yield base
    for _ in range(_SLUG_ATTEMPTS):
        yield f"{base or _FALLBACK_SLUG}-{secrets.token_hex(_SUFFIX_BYTES)}"


def list_projects(db: Session, user_id: int, params: PageParams) -> tuple[list[Project], int]:
    """Return one page of the user's projects, newest first, and the total."""
    stmt = (
        select(Project)
        .where(Project.user_id == user_id)
        .order_by(Project.created_at.desc(), Project.id.desc())
    )
    return paginate(db, stmt, params)


def create_project(db: Session, user_id: int, data: ProjectCreate) -> Project:
    """Create a project with a unique slug made from its name."""
    values = data.model_dump()
    for slug in _slug_candidates(data.name):
        # The database decides whether the slug is free, so simultaneous requests can't clash.
        project = db.scalar(
            insert(Project)
            .values(**values, user_id=user_id, slug=slug)
            .on_conflict_do_nothing(index_elements=[Project.slug])
            .returning(Project)
        )
        if project is not None:
            db.commit()
            db.refresh(project)
            return project
    db.rollback()
    raise ConflictError("Could not create a unique link for this project. Please try again.")


def update_project(db: Session, project_id: int, user_id: int, data: ProjectUpdate) -> Project:
    """Change only the fields that were sent. Renaming keeps the slug.

    Raises ConflictError if the requested slug is taken.
    """
    project = get_owned_project(db, project_id, user_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(project, field, value)
    try:
        db.commit()
    except IntegrityError as exc:
        # The unique slug is the only constraint these fields can break.
        db.rollback()
        raise ConflictError("That link is already taken. Please choose another.") from exc
    db.refresh(project)
    return project


def delete_project(db: Session, project_id: int, user_id: int) -> None:
    """Delete the project. The database cascade removes everything inside it."""
    deleted_id = db.scalar(
        delete(Project)
        .where(Project.id == project_id, Project.user_id == user_id)
        .returning(Project.id)
    )
    if deleted_id is None:
        raise NotFoundError("Project")
    db.commit()


def get_public_project(db: Session, slug: str) -> PublicProjectResponse:
    """Return the public page of a project.

    Raises the same NotFoundError for private and missing projects.
    """
    # Imported here because both services import get_owned_project from this module.
    from app.services import form_service, review_service

    project = None
    # Postgres rejects NUL in text, and no slug contains it.
    if "\x00" not in slug:
        project = db.scalar(
            select(Project).where(Project.slug == slug, Project.is_public.is_(True))
        )
    if project is None:
        raise NotFoundError("Project")

    forms = form_service.list_active_forms(db, project.id)
    reviews = sorted(
        review_service.list_approved_reviews(db, project.id),
        key=lambda review: (review.created_at, review.id),
        reverse=True,
    )
    return PublicProjectResponse(
        name=project.name,
        slug=project.slug,
        description=project.description,
        logo_url=project.logo_url,
        forms=[PublicFormLink.model_validate(form) for form in forms],
        reviews=[PublicReview.model_validate(review) for review in reviews[:PUBLIC_REVIEW_LIMIT]],
    )
