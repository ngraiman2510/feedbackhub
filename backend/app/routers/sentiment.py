"""Sentiment endpoints, under /projects/{project_id}/sentiment."""

from fastapi import APIRouter, status

from app.dependencies import CurrentUser, DbSession
from app.schemas.sentiment import SentimentRetryResponse
from app.services import sentiment_service

router = APIRouter(prefix="/projects/{project_id}/sentiment", tags=["sentiment"])


@router.post("/retry", status_code=status.HTTP_202_ACCEPTED)
def retry_failed_sentiment(
    project_id: int, user: CurrentUser, db: DbSession
) -> SentimentRetryResponse:
    """Run the project's failed analyses again in the background."""
    return SentimentRetryResponse(queued=sentiment_service.retry_failed(db, project_id, user.id))
