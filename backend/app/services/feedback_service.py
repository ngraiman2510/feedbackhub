"""Feedback logic. Owned by the Feedback module.

Locking: anything that creates tags or changes merge links locks the project row first and
feedback rows second, in id order. Sharing one order is what rules out deadlocks.
"""

from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session, load_only, selectinload

from app.exceptions import BadRequestError, NotFoundError
from app.models import Feedback, FeedbackCategory, FormResponse, Project, Tag
from app.pagination import paginate
from app.schemas.common import AnswerValue, PageParams
from app.schemas.feedback import (
    FeedbackCreate,
    FeedbackDetail,
    FeedbackFilters,
    FeedbackOut,
    FeedbackUpdate,
    tag_key,
)
from app.services import project_service, sentiment_service


def create_feedback_from_response(
    db: Session, project_id: int, response: FormResponse, values: dict[str, AnswerValue]
) -> Feedback:
    """Create feedback from a submitted form, with `values` keyed by `system_key`.

    Adds and flushes but does not commit: the caller owns the transaction.
    """
    feedback = Feedback(
        project_id=project_id,
        response=response,
        title=str(values["title"]),
        description=str(values["description"]),
        category=FeedbackCategory(str(values["category"])),
        submitter_name=response.submitter_name,
        submitter_email=response.submitter_email,
    )
    db.add(feedback)
    db.flush()
    return feedback


def list_feedback(
    db: Session, project_id: int, user_id: int, filters: FeedbackFilters, params: PageParams
) -> tuple[list[FeedbackOut], int]:
    """Return one page of unmerged feedback, newest first, and the total number of matches."""
    project_service.get_owned_project(db, project_id, user_id)
    stmt = select(Feedback).where(
        Feedback.project_id == project_id, Feedback.merged_into_id.is_(None)
    )
    if filters.search:
        stmt = stmt.where(
            or_(
                Feedback.title.icontains(filters.search, autoescape=True),
                Feedback.description.icontains(filters.search, autoescape=True),
            )
        )
    if filters.status is not None:
        stmt = stmt.where(Feedback.status == filters.status)
    if filters.category is not None:
        stmt = stmt.where(Feedback.category == filters.category)
    if filters.tag:
        tag = _tags_by_key(db, project_id).get(tag_key(filters.tag))
        if tag is None:
            return [], 0
        stmt = stmt.where(Feedback.tags.any(Tag.id == tag.id))
    if filters.sentiment is not None:
        stmt = stmt.where(Feedback.sentiment.has(label=filters.sentiment))
    stmt = stmt.options(selectinload(Feedback.tags), selectinload(Feedback.sentiment)).order_by(
        Feedback.created_at.desc(), Feedback.id.desc()
    )
    rows, total = paginate(db, stmt, params)
    counts = _merged_counts(db, [row.id for row in rows])
    items = [
        FeedbackOut.model_validate(row).model_copy(update={"merged_count": counts.get(row.id, 0)})
        for row in rows
    ]
    return items, total


def create_feedback(
    db: Session, project_id: int, user_id: int, data: FeedbackCreate
) -> tuple[FeedbackOut, int | None]:
    """Add feedback by hand and queue its analysis.

    Returns the item and the id of the analysis to run, or None if there is nothing to analyze.
    """
    project_service.get_owned_project(db, project_id, user_id)
    with _transaction(db):
        feedback = Feedback(
            project_id=project_id,
            title=data.title,
            description=data.description or "",
            category=data.category,
            status=data.status,
            submitter_name=data.submitter_name,
            submitter_email=data.submitter_email,
            tags=_get_or_create_tags(db, project_id, data.tags),
        )
        db.add(feedback)
        db.flush()
        analysis = sentiment_service.queue_analysis(db, feedback=feedback)
    analysis_id = analysis.id if analysis is not None else None
    return get_feedback(db, feedback.id, user_id), analysis_id


def get_feedback(db: Session, feedback_id: int, user_id: int) -> FeedbackDetail:
    """Return the user's feedback item with the items merged into it, newest first."""
    feedback = db.scalar(
        select(Feedback)
        .where(Feedback.id == feedback_id, Feedback.project.has(Project.user_id == user_id))
        .options(
            selectinload(Feedback.tags),
            selectinload(Feedback.sentiment),
            selectinload(Feedback.merged_items).load_only(
                Feedback.id, Feedback.title, Feedback.created_at
            ),
        )
        .execution_options(populate_existing=True)
    )
    if feedback is None:
        raise NotFoundError("Feedback")
    detail = FeedbackDetail.model_validate(feedback)
    merged = sorted(detail.merged_items, key=lambda item: (item.created_at, item.id), reverse=True)
    return detail.model_copy(update={"merged_items": merged, "merged_count": len(merged)})


def update_feedback(
    db: Session, feedback_id: int, user_id: int, data: FeedbackUpdate
) -> FeedbackDetail:
    """Change only the fields that were sent. `tags` replaces the whole list."""
    changes = data.model_dump(exclude_unset=True, exclude={"tags"})
    if "description" in changes:
        changes["description"] = changes["description"] or ""

    project_id = _get_project_id(db, feedback_id, user_id)
    with _transaction(db):
        # Creating tags locks the project, so it has to come before locking the item.
        tags = None if data.tags is None else _get_or_create_tags(db, project_id, data.tags)
        feedback = _lock_feedback(db, [feedback_id]).get(feedback_id)
        if feedback is None:
            raise NotFoundError("Feedback")
        for field, value in changes.items():
            setattr(feedback, field, value)
        if tags is not None and set(tags) != set(feedback.tags):
            feedback.tags = tags
            # Tags live in another table, so changing them doesn't update the timestamp by itself.
            feedback.updated_at = func.now()
    return get_feedback(db, feedback_id, user_id)


def delete_feedback(db: Session, feedback_id: int, user_id: int) -> None:
    """Delete an item. Items merged into it become separate items again."""
    project_id = _get_project_id(db, feedback_id, user_id)
    with _transaction(db):
        _lock_project(db, project_id)
        deleted_id = db.scalar(
            delete(Feedback)
            .where(Feedback.id == feedback_id)
            .returning(Feedback.id)
            .execution_options(synchronize_session=False)
        )
        if deleted_id is None:
            raise NotFoundError("Feedback")


def merge_feedback(db: Session, feedback_id: int, target_id: int, user_id: int) -> FeedbackDetail:
    """Merge an item, and everything already merged into it, into another item.

    Returns the target. Raises NotFoundError if the user doesn't own both items, and
    BadRequestError if the merge isn't allowed.
    """
    project_id = _get_project_id(db, feedback_id, user_id)
    if target_id == feedback_id:
        raise _invalid_merge("Feedback can't be merged into itself")
    if _get_project_id(db, target_id, user_id) != project_id:
        raise _invalid_merge("Feedback can only be merged within the same project")

    with _transaction(db):
        _lock_project(db, project_id)
        # Check only once the rows are locked: another merge may just have changed them.
        locked = _lock_feedback(db, [feedback_id, target_id])
        source, target = locked.get(feedback_id), locked.get(target_id)
        if source is None or target is None:
            raise NotFoundError("Feedback")
        if source.merged_into_id is not None:
            raise _invalid_merge("This feedback is already merged into another item")
        if target.merged_into_id is not None:
            raise _invalid_merge("The target feedback is already merged into another item")
        db.execute(
            update(Feedback)
            .where(Feedback.merged_into_id == feedback_id)
            .values(merged_into_id=target_id)
            .execution_options(synchronize_session=False)
        )
        source.merged_into_id = target_id
    return get_feedback(db, target_id, user_id)


def _invalid_merge(message: str) -> BadRequestError:
    """Build the error for a merge that isn't allowed."""
    return BadRequestError(message, "INVALID_MERGE")


@contextmanager
def _transaction(db: Session) -> Iterator[None]:
    """Commit at the end, or roll back on an error.

    Rolling back here rather than when the session closes matters: endpoints share one event
    loop, and a request waiting for a lock would block the cleanup that releases it.
    """
    try:
        yield
        db.commit()
    except Exception:
        db.rollback()
        raise


def _get_project_id(db: Session, feedback_id: int, user_id: int) -> int:
    """Return the project of the user's feedback item. Raises NotFoundError if not owned."""
    project_id = db.scalar(
        select(Feedback.project_id).where(
            Feedback.id == feedback_id, Feedback.project.has(Project.user_id == user_id)
        )
    )
    if project_id is None:
        raise NotFoundError("Feedback")
    return project_id


def _lock_project(db: Session, project_id: int) -> None:
    """Lock the project until the transaction ends. New rows that refer to it aren't blocked."""
    locked_id = db.scalar(
        select(Project.id).where(Project.id == project_id).with_for_update(key_share=True)
    )
    if locked_id is None:
        raise NotFoundError("Project")


def _lock_feedback(db: Session, feedback_ids: list[int]) -> dict[int, Feedback]:
    """Lock the items in id order and return their current state by id."""
    rows = db.scalars(
        select(Feedback)
        .where(Feedback.id.in_(feedback_ids))
        .order_by(Feedback.id)
        .with_for_update(key_share=True)
        .execution_options(populate_existing=True)
    )
    return {row.id: row for row in rows}


def _merged_counts(db: Session, feedback_ids: list[int]) -> dict[int, int]:
    """Count the items merged into each of the given items. Items without any are left out."""
    if not feedback_ids:
        return {}
    rows = db.execute(
        select(Feedback.merged_into_id, func.count())
        .where(Feedback.merged_into_id.in_(feedback_ids))
        .group_by(Feedback.merged_into_id)
    )
    return {target_id: count for target_id, count in rows if target_id is not None}


def _tags_by_key(db: Session, project_id: int) -> dict[str, Tag]:
    """Return the project's tags by comparison key.

    Names are compared in Python, because PostgreSQL's lower() depends on the database locale.
    """
    tags = db.scalars(
        select(Tag)
        .where(Tag.project_id == project_id)
        .options(load_only(Tag.id, Tag.name))
        .order_by(Tag.id)
    )
    return {tag_key(tag.name): tag for tag in tags}


def _get_or_create_tags(db: Session, project_id: int, names: list[str]) -> list[Tag]:
    """Return the project's tags with these names, creating missing ones without committing."""
    if not names:
        return []
    existing = _tags_by_key(db, project_id)
    if any(tag_key(name) not in existing for name in names):
        # The unique constraint is case-sensitive, so creation takes turns. Look again after
        # getting the lock, because another request may have just created the same tag.
        _lock_project(db, project_id)
        existing = _tags_by_key(db, project_id)
        for name in names:
            if tag_key(name) not in existing:
                tag = Tag(project_id=project_id, name=name)
                db.add(tag)
                existing[tag_key(name)] = tag
        db.flush()
    return [existing[tag_key(name)] for name in names]
