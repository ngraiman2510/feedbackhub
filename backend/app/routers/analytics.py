"""Analytics endpoints, under /projects/{project_id}/analytics."""

from datetime import date
from typing import Annotated, TypeAlias

from fastapi import APIRouter, Depends, Query

from app.dependencies import CurrentUser, DbSession
from app.schemas.analytics import (
    AnalyticsCategories,
    AnalyticsForms,
    AnalyticsSummary,
    AnalyticsTrends,
)
from app.schemas.common import ErrorResponse
from app.services import analytics_service
from app.services.analytics_service import DateRange
from app.services.project_service import get_owned_project

router = APIRouter(
    prefix="/projects/{project_id}/analytics",
    tags=["analytics"],
    responses={
        400: {"model": ErrorResponse, "description": "Invalid date range"},
        404: {"model": ErrorResponse, "description": "Project not found"},
    },
)


def get_date_range(
    from_date: Annotated[
        date | None,
        Query(alias="from", description="First UTC date. Defaults to 30 days ending on `to`."),
    ] = None,
    to_date: Annotated[
        date | None, Query(alias="to", description="Last UTC date, inclusive. Defaults to today.")
    ] = None,
) -> DateRange:
    """Read the `from` and `to` query parameters."""
    return analytics_service.resolve_date_range(from_date, to_date)


Dates: TypeAlias = Annotated[DateRange, Depends(get_date_range)]


# `user` comes before `dates` so that a missing token is reported before a bad range.
@router.get("/summary")
def get_summary(
    project_id: int, user: CurrentUser, dates: Dates, db: DbSession
) -> AnalyticsSummary:
    """Return totals, the average rating, and the sentiment split."""
    project = get_owned_project(db, project_id, user.id)
    return analytics_service.get_summary(db, project.id, dates)


@router.get("/trends")
def get_trends(project_id: int, user: CurrentUser, dates: Dates, db: DbSession) -> AnalyticsTrends:
    """Return daily feedback volume and sentiment, including days without activity."""
    project = get_owned_project(db, project_id, user.id)
    return analytics_service.get_trends(db, project.id, dates)


@router.get("/categories")
def get_categories(
    project_id: int, user: CurrentUser, dates: Dates, db: DbSession
) -> AnalyticsCategories:
    """Return the feedback count for each category."""
    project = get_owned_project(db, project_id, user.id)
    return analytics_service.get_categories(db, project.id, dates)


@router.get("/forms")
def get_forms(project_id: int, user: CurrentUser, dates: Dates, db: DbSession) -> AnalyticsForms:
    """Return the number of responses to each form."""
    project = get_owned_project(db, project_id, user.id)
    return analytics_service.get_forms(db, project.id, dates)
