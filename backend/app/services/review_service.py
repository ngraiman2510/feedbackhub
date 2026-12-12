"""Review logic. Owned by the Feedback module."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.exceptions import NotFoundError
from app.models import FormResponse, Project, Review, ReviewStatus, SentimentLabel
from app.pagination import paginate
from app.schemas.common import AnswerValue, PageParams
from app.services import project_service

PUBLIC_REVIEW_LIMIT = 50


def create_review_from_response(
    db: Session, project_id: int, response: FormResponse, values: dict[str, AnswerValue]
) -> Review:
    """Create a pending review from a submitted form, with `values` keyed by `system_key`.

    Adds and flushes but does not commit: the caller owns the transaction.
    """
    review = Review(
        project_id=project_id,
        response=response,
        rating=int(values["rating"]),
        comment=str(values["comment"]),
        reviewer_name=response.submitter_name,
        status=ReviewStatus.PENDING,
    )
    db.add(review)
    db.flush()
    return review


def list_approved_reviews(db: Session, project_id: int) -> list[Review]:
    """Return the project's newest approved reviews. Used by the public project page."""
    stmt = (
        select(Review)
        .where(Review.project_id == project_id, Review.status == ReviewStatus.APPROVED)
        .order_by(Review.created_at.desc(), Review.id.desc())
        .limit(PUBLIC_REVIEW_LIMIT)
    )
    return list(db.scalars(stmt).all())


def list_reviews(
    db: Session,
    project_id: int,
    user_id: int,
    params: PageParams,
    *,
    status: ReviewStatus | None = None,
    rating: int | None = None,
    sentiment: SentimentLabel | None = None,
) -> tuple[list[Review], int]:
    """Return one page of the project's reviews, newest first, and the total number of matches."""
    project_service.get_owned_project(db, project_id, user_id)
    stmt = select(Review).where(Review.project_id == project_id)
    if status is not None:
        stmt = stmt.where(Review.status == status)
    if rating is not None:
        stmt = stmt.where(Review.rating == rating)
    if sentiment is not None:
        stmt = stmt.where(Review.sentiment.has(label=sentiment))
    stmt = stmt.options(selectinload(Review.sentiment)).order_by(
        Review.created_at.desc(), Review.id.desc()
    )
    return paginate(db, stmt, params)


def set_review_status(db: Session, review_id: int, user_id: int, status: ReviewStatus) -> Review:
    """Change the moderation status. Any status can follow any other."""
    # The lock keeps the review from being deleted between the read and the update.
    review = db.scalar(
        select(Review)
        .where(Review.id == review_id, Review.project.has(Project.user_id == user_id))
        .with_for_update(key_share=True)
    )
    if review is None:
        raise NotFoundError("Review")
    review.status = status
    db.commit()
    return review


def delete_review(db: Session, review_id: int, user_id: int) -> None:
    """Delete a review and its sentiment. The form response it came from stays."""
    deleted_id = db.scalar(
        delete(Review)
        .where(Review.id == review_id, Review.project.has(Project.user_id == user_id))
        .returning(Review.id)
        .execution_options(synchronize_session=False)
    )
    if deleted_id is None:
        raise NotFoundError("Review")
    db.commit()
