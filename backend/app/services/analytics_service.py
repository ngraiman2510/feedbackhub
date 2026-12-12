"""Analytics logic. Owned by the Analytics module.

Every function runs a fixed number of aggregate queries, whatever the amount of data. Callers
check project ownership first.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy import ColumnElement, Date, Subquery, and_, cast, func, select, union_all
from sqlalchemy.orm import InstrumentedAttribute, Session

from app.exceptions import BadRequestError
from app.models import (
    Feedback,
    FeedbackCategory,
    Form,
    FormPurpose,
    FormResponse,
    Review,
    ReviewStatus,
    SentimentAnalysis,
    SentimentLabel,
    SentimentStatus,
)
from app.schemas.analytics import (
    AnalyticsCategories,
    AnalyticsForms,
    AnalyticsSummary,
    AnalyticsTrends,
    CategoryCount,
    FormResponseCount,
    SentimentTotals,
    TrendPoint,
)

DEFAULT_RANGE_DAYS = 30
MAX_RANGE_DAYS = 366


@dataclass(frozen=True)
class DateRange:
    """Inclusive UTC dates."""

    from_date: date
    to_date: date

    def contains(self, column: InstrumentedAttribute[datetime]) -> ColumnElement[bool]:
        """Match timestamps in the range.

        Compares the bare column with explicit UTC instants, so an index can serve it and the
        database session's time zone has no effect.
        """
        start = datetime.combine(self.from_date, time.min, UTC)
        end = datetime.combine(self.to_date + timedelta(days=1), time.min, UTC)
        return and_(column >= start, column < end)

    def days(self) -> list[date]:
        """Return every date in the range, oldest first."""
        count = (self.to_date - self.from_date).days + 1
        return [self.from_date + timedelta(days=offset) for offset in range(count)]


def resolve_date_range(from_date: date | None, to_date: date | None) -> DateRange:
    """Fill in missing dates and check the range.

    `to` defaults to today (UTC), and `from` to the start of the 30 days ending on `to`.
    Raises BadRequestError if the range is backwards, too long, or outside the calendar.
    """
    end = to_date or datetime.now(UTC).date()
    try:
        start = from_date or end - timedelta(days=DEFAULT_RANGE_DAYS - 1)
        end + timedelta(days=1)  # The exclusive upper bound has to exist too.
    except OverflowError:
        raise BadRequestError("The dates are out of range", "INVALID_DATE_RANGE") from None
    if start > end:
        raise BadRequestError("The start date must not be after the end date", "INVALID_DATE_RANGE")
    if (end - start).days + 1 > MAX_RANGE_DAYS:
        raise BadRequestError(
            f"The date range can cover at most {MAX_RANGE_DAYS} days", "INVALID_DATE_RANGE"
        )
    return DateRange(start, end)


def _utc_day(
    column: ColumnElement[datetime] | InstrumentedAttribute[datetime],
) -> ColumnElement[date]:
    """Convert a timestamp to its UTC date, whatever the session's time zone is."""
    return cast(func.timezone("UTC", column), Date)


def _feedback_filter(project_id: int, dates: DateRange) -> ColumnElement[bool]:
    """Match the project's feedback in the range, leaving out merged items."""
    return and_(
        Feedback.project_id == project_id,
        Feedback.merged_into_id.is_(None),
        dates.contains(Feedback.created_at),
    )


def _review_filter(project_id: int, dates: DateRange) -> ColumnElement[bool]:
    """Match the project's reviews in the range, leaving out rejected ones."""
    return and_(
        Review.project_id == project_id,
        Review.status != ReviewStatus.REJECTED,
        dates.contains(Review.created_at),
    )


def _analyzed_items(project_id: int, dates: DateRange) -> Subquery:
    """Select one row per analyzed item: when it was submitted, and its sentiment.

    An analysis has exactly one target and targets are unique, so no item repeats. Responses to
    feedback and review forms count through the feedback or review they created.
    """
    feedback = (
        select(
            Feedback.created_at.label("submitted_at"),
            SentimentAnalysis.status,
            SentimentAnalysis.label,
        )
        .join(SentimentAnalysis, SentimentAnalysis.feedback_id == Feedback.id)
        .where(_feedback_filter(project_id, dates))
    )
    reviews = (
        select(Review.created_at, SentimentAnalysis.status, SentimentAnalysis.label)
        .join(SentimentAnalysis, SentimentAnalysis.review_id == Review.id)
        .where(_review_filter(project_id, dates))
    )
    survey_responses = (
        select(FormResponse.submitted_at, SentimentAnalysis.status, SentimentAnalysis.label)
        .join(Form, Form.id == FormResponse.form_id)
        .join(SentimentAnalysis, SentimentAnalysis.response_id == FormResponse.id)
        .where(
            Form.project_id == project_id,
            Form.purpose == FormPurpose.SURVEY,
            dates.contains(FormResponse.submitted_at),
        )
    )
    return union_all(feedback, reviews, survey_responses).subquery("analyzed_items")


def _count_label(items: Subquery, label: SentimentLabel) -> ColumnElement[int]:
    """Count completed analyses with a label."""
    return func.count().filter(items.c.status == SentimentStatus.COMPLETED, items.c.label == label)


def get_summary(db: Session, project_id: int, dates: DateRange) -> AnalyticsSummary:
    """Return the totals, average rating, and sentiment split for the range."""
    feedback_count = db.scalar(
        select(func.count()).select_from(Feedback).where(_feedback_filter(project_id, dates))
    )
    review_count, average_rating = db.execute(
        select(func.count(), func.round(func.avg(Review.rating), 2)).where(
            _review_filter(project_id, dates)
        )
    ).one()
    response_count = db.scalar(
        select(func.count())
        .select_from(FormResponse)
        .join(Form, Form.id == FormResponse.form_id)
        .where(Form.project_id == project_id, dates.contains(FormResponse.submitted_at))
    )
    items = _analyzed_items(project_id, dates)
    positive, neutral, negative, pending, failed = db.execute(
        select(
            _count_label(items, SentimentLabel.POSITIVE),
            _count_label(items, SentimentLabel.NEUTRAL),
            _count_label(items, SentimentLabel.NEGATIVE),
            func.count().filter(items.c.status == SentimentStatus.PENDING),
            func.count().filter(items.c.status == SentimentStatus.FAILED),
        )
    ).one()
    return AnalyticsSummary(
        from_date=dates.from_date,
        to_date=dates.to_date,
        feedback_count=feedback_count or 0,
        review_count=review_count,
        response_count=response_count or 0,
        average_rating=None if average_rating is None else float(average_rating),
        sentiment=SentimentTotals(
            positive=positive,
            neutral=neutral,
            negative=negative,
            pending=pending,
            failed=failed,
        ),
    )


def get_trends(db: Session, project_id: int, dates: DateRange) -> AnalyticsTrends:
    """Return feedback volume and completed sentiment for every day in the range."""
    feedback_day = _utc_day(Feedback.created_at).label("day")
    feedback_by_day: dict[date, int] = {
        day: count
        for day, count in db.execute(
            select(feedback_day, func.count())
            .where(_feedback_filter(project_id, dates))
            .group_by(feedback_day)
        )
    }

    items = _analyzed_items(project_id, dates)
    item_day = _utc_day(items.c.submitted_at).label("day")
    sentiment_by_day: dict[date, tuple[int, int, int]] = {
        day: (positive, neutral, negative)
        for day, positive, neutral, negative in db.execute(
            select(
                item_day,
                _count_label(items, SentimentLabel.POSITIVE),
                _count_label(items, SentimentLabel.NEUTRAL),
                _count_label(items, SentimentLabel.NEGATIVE),
            ).group_by(item_day)
        )
    }

    points: list[TrendPoint] = []
    for day in dates.days():
        positive, neutral, negative = sentiment_by_day.get(day, (0, 0, 0))
        points.append(
            TrendPoint(
                date=day,
                feedback_count=feedback_by_day.get(day, 0),
                positive=positive,
                neutral=neutral,
                negative=negative,
            )
        )
    return AnalyticsTrends(from_date=dates.from_date, to_date=dates.to_date, points=points)


def get_categories(db: Session, project_id: int, dates: DateRange) -> AnalyticsCategories:
    """Return the feedback count of all three categories, most first."""
    counts: dict[FeedbackCategory, int] = {
        category: count
        for category, count in db.execute(
            select(Feedback.category, func.count())
            .where(_feedback_filter(project_id, dates))
            .group_by(Feedback.category)
        )
    }
    items = [CategoryCount(category=name, count=counts.get(name, 0)) for name in FeedbackCategory]
    # The sort is stable, so ties keep the order of the enum.
    items.sort(key=lambda item: item.count, reverse=True)
    return AnalyticsCategories(from_date=dates.from_date, to_date=dates.to_date, items=items)


def get_forms(db: Session, project_id: int, dates: DateRange) -> AnalyticsForms:
    """Return the response count of every form in the project, most first."""
    response_count = func.count(FormResponse.id)
    rows = db.execute(
        select(Form.id, Form.title, Form.purpose, response_count)
        # The dates belong in the join, so that forms without responses in the range remain.
        .outerjoin(
            FormResponse,
            and_(FormResponse.form_id == Form.id, dates.contains(FormResponse.submitted_at)),
        )
        .where(Form.project_id == project_id)
        .group_by(Form.id)
        .order_by(response_count.desc(), Form.title, Form.id)
    )
    return AnalyticsForms(
        from_date=dates.from_date,
        to_date=dates.to_date,
        items=[
            FormResponseCount(form_id=form_id, title=title, purpose=purpose, response_count=count)
            for form_id, title, purpose, count in rows
        ],
    )
