"""Feedback endpoints: /projects/{project_id}/feedback and /feedback/{feedback_id}."""

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status

from app.dependencies import CurrentUser, DbSession
from app.models import FeedbackCategory, FeedbackStatus, SentimentLabel
from app.schemas.common import Page, PageParams
from app.schemas.feedback import (
    FeedbackCreate,
    FeedbackDetail,
    FeedbackFilters,
    FeedbackMerge,
    FeedbackOut,
    FeedbackUpdate,
    FilterText,
)
from app.services import feedback_service, sentiment_service

router = APIRouter(tags=["feedback"])


def get_filters(
    search: Annotated[FilterText | None, Query()] = None,
    status: Annotated[FeedbackStatus | None, Query()] = None,
    category: Annotated[FeedbackCategory | None, Query()] = None,
    tag: Annotated[FilterText | None, Query()] = None,
    sentiment: Annotated[SentimentLabel | None, Query()] = None,
) -> FeedbackFilters:
    """Collect the list filters from the query string."""
    return FeedbackFilters(
        search=search, status=status, category=category, tag=tag, sentiment=sentiment
    )


@router.get("/projects/{project_id}/feedback", response_model=Page[FeedbackOut])
def list_feedback(
    project_id: int,
    filters: Annotated[FeedbackFilters, Depends(get_filters)],
    params: Annotated[PageParams, Depends()],
    db: DbSession,
    user: CurrentUser,
) -> Page[FeedbackOut]:
    """List a project's feedback, newest first, without merged items."""
    items, total = feedback_service.list_feedback(db, project_id, user.id, filters, params)
    return Page(items=items, total=total, page=params.page, page_size=params.page_size)


@router.post(
    "/projects/{project_id}/feedback",
    response_model=FeedbackOut,
    status_code=status.HTTP_201_CREATED,
)
def create_feedback(
    project_id: int,
    data: FeedbackCreate,
    background_tasks: BackgroundTasks,
    db: DbSession,
    user: CurrentUser,
) -> FeedbackOut:
    """Add feedback by hand, then analyze its sentiment in the background."""
    feedback, analysis_id = feedback_service.create_feedback(db, project_id, user.id, data)
    if analysis_id is not None:
        background_tasks.add_task(sentiment_service.enqueue_analyses, [analysis_id])
    return feedback


@router.get("/feedback/{feedback_id}", response_model=FeedbackDetail)
def get_feedback(feedback_id: int, db: DbSession, user: CurrentUser) -> FeedbackDetail:
    """Get a feedback item with the items merged into it."""
    return feedback_service.get_feedback(db, feedback_id, user.id)


@router.put("/feedback/{feedback_id}", response_model=FeedbackDetail)
def update_feedback(
    feedback_id: int, data: FeedbackUpdate, db: DbSession, user: CurrentUser
) -> FeedbackDetail:
    """Update the fields that are sent. `tags` replaces the whole list."""
    return feedback_service.update_feedback(db, feedback_id, user.id, data)


@router.delete("/feedback/{feedback_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_feedback(feedback_id: int, db: DbSession, user: CurrentUser) -> None:
    """Delete a feedback item. Items merged into it return to the list."""
    feedback_service.delete_feedback(db, feedback_id, user.id)


@router.post("/feedback/{feedback_id}/merge", response_model=FeedbackDetail)
def merge_feedback(
    feedback_id: int, data: FeedbackMerge, db: DbSession, user: CurrentUser
) -> FeedbackDetail:
    """Merge a feedback item into another and return the target."""
    return feedback_service.merge_feedback(db, feedback_id, data.target_id, user.id)
