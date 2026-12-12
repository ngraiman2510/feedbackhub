"""Review endpoints: /projects/{project_id}/reviews and /reviews/{review_id}."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.dependencies import CurrentUser, DbSession
from app.models import ReviewStatus, SentimentLabel
from app.schemas.common import Page, PageParams
from app.schemas.review import ReviewOut, ReviewStatusUpdate
from app.services import review_service

router = APIRouter(tags=["reviews"])


@router.get("/projects/{project_id}/reviews", response_model=Page[ReviewOut])
def list_reviews(
    project_id: int,
    params: Annotated[PageParams, Depends()],
    db: DbSession,
    user: CurrentUser,
    status: Annotated[ReviewStatus | None, Query()] = None,
    rating: Annotated[int | None, Query(ge=1, le=5)] = None,
    sentiment: Annotated[SentimentLabel | None, Query()] = None,
) -> Page[ReviewOut]:
    """List a project's reviews, newest first."""
    reviews, total = review_service.list_reviews(
        db, project_id, user.id, params, status=status, rating=rating, sentiment=sentiment
    )
    return Page(
        items=[ReviewOut.model_validate(review) for review in reviews],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


@router.put("/reviews/{review_id}/status", response_model=ReviewOut)
def update_review_status(
    review_id: int, data: ReviewStatusUpdate, db: DbSession, user: CurrentUser
) -> ReviewOut:
    """Approve or reject a review, or return it to pending."""
    review = review_service.set_review_status(db, review_id, user.id, data.status)
    return ReviewOut.model_validate(review)


@router.delete("/reviews/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_review(review_id: int, db: DbSession, user: CurrentUser) -> None:
    """Delete a review."""
    review_service.delete_review(db, review_id, user.id)
