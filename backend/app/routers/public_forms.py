"""Public form endpoints, under /public/forms. No login."""

from fastapi import APIRouter, BackgroundTasks, Request, status

from app.dependencies import DbSession
from app.rate_limit import limiter
from app.schemas.form import PublicForm, SubmissionCreate, SubmissionResult
from app.services import form_service, sentiment_service

router = APIRouter(prefix="/public/forms", tags=["public"])


@router.get("/{slug}")
def get_public_form(slug: str, db: DbSession) -> PublicForm:
    """Return an active form for a customer to fill in."""
    return form_service.get_public_form(db, slug)


@router.post("/{slug}/responses", status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
def submit_response(
    request: Request,  # The rate limiter needs it.
    slug: str,
    data: SubmissionCreate,
    db: DbSession,
    background_tasks: BackgroundTasks,
) -> SubmissionResult:
    """Save a customer's answers, then analyze their sentiment in the background."""
    analysis_id = form_service.submit_response(db, slug, data)
    if analysis_id is not None:
        background_tasks.add_task(sentiment_service.enqueue_analyses, [analysis_id])
    return SubmissionResult(message="Thank you! Your response has been sent.")
