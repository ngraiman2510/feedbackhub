"""Request and response shapes for reviews."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models import ReviewStatus
from app.schemas.common import SentimentSummary


class ReviewStatusUpdate(BaseModel):
    """The new moderation status."""

    status: ReviewStatus


class ReviewOut(BaseModel):
    """A customer review as its project's owner sees it."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    rating: int
    comment: str
    reviewer_name: str | None
    status: ReviewStatus
    sentiment: SentimentSummary | None
    created_at: datetime
