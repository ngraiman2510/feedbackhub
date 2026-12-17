"""Analytics logic. Owned by the Analytics module.

Every function runs a fixed number of aggregate queries, whatever the amount of data. A report
covers either one project, given by its id, or all of a user's projects (`AllProjects`). Callers
check project ownership before passing a project id.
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
    Project,
    Review,
    ReviewStatus,
    SentimentAnalysis,
    SentimentLabel,
    SentimentStatus,
)
from app.schemas.analytics import (
    AnalyticsCategories,
    AnalyticsForms,
    AnalyticsRatings,
    AnalyticsSummary,
    AnalyticsTrends,
    CategoryCount,
    FormResponseCount,
    ProjectActivity,
    RatingCount,
    SentimentCounts,
    SentimentTotals,
    TrendPoint,
)
from app.schemas.common import PageParams

DEFAULT_RANGE_DAYS = 30
MAX_RANGE_DAYS = 366
MIN_RATING = 1
MAX_RATING = 5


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


@dataclass(frozen=True)
class AllProjects:
    """Every project the user owns."""

    user_id: int


Scope = int | AllProjects
"""One project's id, or all of a user's projects."""


def _in_scope(column: InstrumentedAttribute[int], scope: Scope) -> ColumnElement[bool]:
    """Match rows whose project is in the scope."""
    if isinstance(scope, AllProjects):
        owned = select(Project.id).where(Project.user_id == scope.user_id)
        return column.in_(owned)
    return column == scope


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


def _feedback_filter(scope: Scope, dates: DateRange) -> ColumnElement[bool]:
    """Match the scope's feedback in the range, leaving out merged items."""
    return and_(
        _in_scope(Feedback.project_id, scope),
        Feedback.merged_into_id.is_(None),
        dates.contains(Feedback.created_at),
    )


def _review_filter(scope: Scope, dates: DateRange) -> ColumnElement[bool]:
    """Match the scope's reviews in the range, leaving out rejected ones."""
    return and_(
        _in_scope(Review.project_id, scope),
        Review.status != ReviewStatus.REJECTED,
        dates.contains(Review.created_at),
    )


def _response_filter(scope: Scope, dates: DateRange) -> ColumnElement[bool]:
    """Match the scope's form responses in the range. Needs a join to Form."""
    return and_(_in_scope(Form.project_id, scope), dates.contains(FormResponse.submitted_at))


def _analyzed_items(scope: Scope, dates: DateRange) -> Subquery:
    """Select one row per analyzed item: its project, when it was submitted, and its sentiment.

    An analysis has exactly one target and targets are unique, so no item repeats. Responses to
    feedback and review forms count through the feedback or review they created.
    """
    feedback = (
        select(
            Feedback.project_id.label("project_id"),
            Feedback.created_at.label("submitted_at"),
            SentimentAnalysis.status,
            SentimentAnalysis.label,
        )
        .join(SentimentAnalysis, SentimentAnalysis.feedback_id == Feedback.id)
        .where(_feedback_filter(scope, dates))
    )
    reviews = (
        select(
            Review.project_id, Review.created_at, SentimentAnalysis.status, SentimentAnalysis.label
        )
        .join(SentimentAnalysis, SentimentAnalysis.review_id == Review.id)
        .where(_review_filter(scope, dates))
    )
    survey_responses = (
        select(
            Form.project_id,
            FormResponse.submitted_at,
            SentimentAnalysis.status,
            SentimentAnalysis.label,
        )
        .join(Form, Form.id == FormResponse.form_id)
        .join(SentimentAnalysis, SentimentAnalysis.response_id == FormResponse.id)
        .where(_response_filter(scope, dates), Form.purpose == FormPurpose.SURVEY)
    )
    return union_all(feedback, reviews, survey_responses).subquery("analyzed_items")


def _count_label(items: Subquery, label: SentimentLabel) -> ColumnElement[int]:
    """Count completed analyses with a label."""
    return func.count().filter(items.c.status == SentimentStatus.COMPLETED, items.c.label == label)


def get_summary(db: Session, scope: Scope, dates: DateRange) -> AnalyticsSummary:
    """Return the totals, average rating, and sentiment split for the range."""
    feedback_count = db.scalar(
        select(func.count()).select_from(Feedback).where(_feedback_filter(scope, dates))
    )
    review_count, average_rating = db.execute(
        select(func.count(), func.round(func.avg(Review.rating), 2)).where(
            _review_filter(scope, dates)
        )
    ).one()
    response_count = db.scalar(
        select(func.count())
        .select_from(FormResponse)
        .join(Form, Form.id == FormResponse.form_id)
        .where(_response_filter(scope, dates))
    )
    items = _analyzed_items(scope, dates)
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


def get_trends(db: Session, scope: Scope, dates: DateRange) -> AnalyticsTrends:
    """Return feedback volume and completed sentiment for every day in the range."""
    feedback_day = _utc_day(Feedback.created_at).label("day")
    feedback_by_day: dict[date, int] = {
        day: count
        for day, count in db.execute(
            select(feedback_day, func.count())
            .where(_feedback_filter(scope, dates))
            .group_by(feedback_day)
        )
    }

    items = _analyzed_items(scope, dates)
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


def get_categories(db: Session, scope: Scope, dates: DateRange) -> AnalyticsCategories:
    """Return the feedback count of all three categories, most first."""
    counts: dict[FeedbackCategory, int] = {
        category: count
        for category, count in db.execute(
            select(Feedback.category, func.count())
            .where(_feedback_filter(scope, dates))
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


def get_ratings(db: Session, scope: Scope, dates: DateRange) -> AnalyticsRatings:
    """Return how many reviews gave each rating, from 5 down to 1. Rejected reviews are left out."""
    counts: dict[int, int] = {
        rating: count
        for rating, count in db.execute(
            select(Review.rating, func.count())
            .where(_review_filter(scope, dates))
            .group_by(Review.rating)
        )
    }
    items = [
        RatingCount(rating=rating, count=counts.get(rating, 0))
        for rating in range(MAX_RATING, MIN_RATING - 1, -1)
    ]
    return AnalyticsRatings(from_date=dates.from_date, to_date=dates.to_date, items=items)


def get_project_activity(
    db: Session, user_id: int, dates: DateRange, params: PageParams
) -> tuple[list[ProjectActivity], int]:
    """Return one page of the user's projects with their numbers for the range, and the total.

    Busiest first: by feedback, reviews and responses together, then by name.
    """
    scope = AllProjects(user_id)
    feedback = (
        select(Feedback.project_id, func.count().label("n"))
        .where(_feedback_filter(scope, dates))
        .group_by(Feedback.project_id)
        .subquery("feedback")
    )
    reviews = (
        select(
            Review.project_id,
            func.count().label("n"),
            func.round(func.avg(Review.rating), 2).label("average"),
        )
        .where(_review_filter(scope, dates))
        .group_by(Review.project_id)
        .subquery("reviews")
    )
    responses = (
        select(Form.project_id, func.count().label("n"))
        .select_from(FormResponse)
        .join(Form, Form.id == FormResponse.form_id)
        .where(_response_filter(scope, dates))
        .group_by(Form.project_id)
        .subquery("responses")
    )
    items = _analyzed_items(scope, dates)
    sentiment = (
        select(
            items.c.project_id,
            _count_label(items, SentimentLabel.POSITIVE).label("positive"),
            _count_label(items, SentimentLabel.NEUTRAL).label("neutral"),
            _count_label(items, SentimentLabel.NEGATIVE).label("negative"),
        )
        .group_by(items.c.project_id)
        .subquery("sentiment")
    )
    feedback_count = func.coalesce(feedback.c.n, 0)
    review_count = func.coalesce(reviews.c.n, 0)
    response_count = func.coalesce(responses.c.n, 0)
    rows = db.execute(
        select(
            Project.id,
            Project.name,
            feedback_count,
            review_count,
            response_count,
            reviews.c.average,
            func.coalesce(sentiment.c.positive, 0),
            func.coalesce(sentiment.c.neutral, 0),
            func.coalesce(sentiment.c.negative, 0),
        )
        .outerjoin(feedback, feedback.c.project_id == Project.id)
        .outerjoin(reviews, reviews.c.project_id == Project.id)
        .outerjoin(responses, responses.c.project_id == Project.id)
        .outerjoin(sentiment, sentiment.c.project_id == Project.id)
        .where(Project.user_id == user_id)
        .order_by((feedback_count + review_count + response_count).desc(), Project.name, Project.id)
        .offset(params.offset)
        .limit(params.page_size)
    )
    page = [
        ProjectActivity(
            project_id=project_id,
            name=name,
            feedback_count=feedback_n,
            review_count=review_n,
            response_count=response_n,
            average_rating=None if average is None else float(average),
            sentiment=SentimentCounts(positive=positive, neutral=neutral, negative=negative),
        )
        for (
            project_id,
            name,
            feedback_n,
            review_n,
            response_n,
            average,
            positive,
            neutral,
            negative,
        ) in rows
    ]
    total = db.scalar(select(func.count()).select_from(Project).where(Project.user_id == user_id))
    return page, total or 0
