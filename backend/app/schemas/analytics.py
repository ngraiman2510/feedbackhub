"""Schemas for the analytics endpoints."""

from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.models import FeedbackCategory, FormPurpose


class AnalyticsRange(BaseModel):
    """The inclusive UTC dates a result covers. `from` is a Python keyword, hence the alias."""

    model_config = ConfigDict(populate_by_name=True)

    from_date: date = Field(alias="from")
    to_date: date = Field(alias="to")


class SentimentTotals(BaseModel):
    """Completed analyses by label, and how many are still pending or have failed."""

    positive: int
    neutral: int
    negative: int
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
