"""Schemas for the analytics endpoints."""

from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.models import FeedbackCategory, FormPurpose


class AnalyticsRange(BaseModel):
    """The inclusive UTC dates a result covers. `from` is a Python keyword, hence the alias."""

    model_config = ConfigDict(populate_by_name=True)

    from_date: date = Field(alias="from")
    to_date: date = Field(alias="to")


class SentimentCounts(BaseModel):
    """Completed analyses by label."""

    positive: int
    neutral: int
    negative: int


class SentimentTotals(SentimentCounts):
    """Completed analyses by label, and how many are still pending or have failed."""

    pending: int
    failed: int


class AnalyticsSummary(AnalyticsRange):
    """Totals for the range. `average_rating` is null when there are no reviews."""

    feedback_count: int
    review_count: int
    response_count: int
    average_rating: float | None
    sentiment: SentimentTotals


class TrendPoint(BaseModel):
    """Activity on one UTC day."""

    date: date
    feedback_count: int
    positive: int
    neutral: int
    negative: int


class AnalyticsTrends(AnalyticsRange):
    """One point for every day in the range, oldest first."""

    points: list[TrendPoint]


class CategoryCount(BaseModel):
    """Feedback in one category."""

    category: FeedbackCategory
    count: int


class AnalyticsCategories(AnalyticsRange):
    """Every category, most used first."""

    items: list[CategoryCount]


class FormResponseCount(BaseModel):
    """Responses to one form."""

    form_id: int
    title: str
    purpose: FormPurpose
    response_count: int


class AnalyticsForms(AnalyticsRange):
    """Every form in the project, most responses first."""

    items: list[FormResponseCount]


class RatingCount(BaseModel):
    """Reviews that gave one rating."""

    rating: int = Field(ge=1, le=5)
    count: int


class AnalyticsRatings(AnalyticsRange):
    """Every rating from 5 down to 1, leaving out rejected reviews."""

    items: list[RatingCount]


class ProjectActivity(BaseModel):
    """One project's numbers for the range. `average_rating` is null when it has no reviews."""

    project_id: int
    name: str
    feedback_count: int
    review_count: int
    response_count: int
    average_rating: float | None
    sentiment: SentimentCounts


class AnalyticsProjects(AnalyticsRange):
    """One page of the user's projects, busiest first."""

    items: list[ProjectActivity]
    total: int
    page: int
    page_size: int
