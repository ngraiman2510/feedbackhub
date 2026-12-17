"""Analytics endpoints: one project's under /projects/{project_id}/analytics, and the same
reports across all of the user's projects under /analytics."""

from datetime import date
from typing import Annotated, TypeAlias

from fastapi import APIRouter, Depends, Query

from app.dependencies import CurrentUser, DbSession
from app.schemas.analytics import (
    AnalyticsCategories,
    AnalyticsForms,
    AnalyticsProjects,
    AnalyticsRatings,
    AnalyticsSummary,
    AnalyticsTrends,
)
from app.schemas.common import ErrorResponse, PageParams
from app.services import analytics_service
from app.services.analytics_service import AllProjects, DateRange
from app.services.project_service import get_owned_project

router = APIRouter(
    prefix="/projects/{project_id}/analytics",
    tags=["analytics"],
    responses={
        400: {"model": ErrorResponse, "description": "Invalid date range"},
        404: {"model": ErrorResponse, "description": "Project not found"},
    },
)
overview_router = APIRouter(
    prefix="/analytics",
    tags=["analytics"],
    responses={400: {"model": ErrorResponse, "description": "Invalid date range"}},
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


@router.get("/ratings")
def get_ratings(
    project_id: int, user: CurrentUser, dates: Dates, db: DbSession
) -> AnalyticsRatings:
    """Return how many reviews gave each rating, from 5 down to 1."""
    project = get_owned_project(db, project_id, user.id)
    return analytics_service.get_ratings(db, project.id, dates)


# --- Across all of the user's projects ---


@overview_router.get("/summary")
def get_overview_summary(user: CurrentUser, dates: Dates, db: DbSession) -> AnalyticsSummary:
    """Return totals, the average rating, and the sentiment split across all projects."""
    return analytics_service.get_summary(db, AllProjects(user.id), dates)


@overview_router.get("/trends")
def get_overview_trends(user: CurrentUser, dates: Dates, db: DbSession) -> AnalyticsTrends:
    """Return daily feedback volume and sentiment across all projects."""
    return analytics_service.get_trends(db, AllProjects(user.id), dates)


@overview_router.get("/categories")
def get_overview_categories(user: CurrentUser, dates: Dates, db: DbSession) -> AnalyticsCategories:
    """Return the feedback count for each category across all projects."""
    return analytics_service.get_categories(db, AllProjects(user.id), dates)


@overview_router.get("/ratings")
def get_overview_ratings(user: CurrentUser, dates: Dates, db: DbSession) -> AnalyticsRatings:
    """Return how many reviews gave each rating across all projects."""
    return analytics_service.get_ratings(db, AllProjects(user.id), dates)


@overview_router.get("/projects")
def get_overview_projects(
    params: Annotated[PageParams, Depends()], user: CurrentUser, dates: Dates, db: DbSession
) -> AnalyticsProjects:
    """Return one page of the user's projects with their numbers, busiest first."""
    items, total = analytics_service.get_project_activity(db, user.id, dates, params)
    return AnalyticsProjects(
        from_date=dates.from_date,
        to_date=dates.to_date,
        items=items,
        total=total,
        page=params.page,
        page_size=params.page_size,
    )
