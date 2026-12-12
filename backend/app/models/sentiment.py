"""AI sentiment results for feedback, reviews, and survey responses."""

from datetime import datetime
from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import CreatedAtMixin, enum_type

if TYPE_CHECKING:
    from app.models.feedback import Feedback
    from app.models.form import FormResponse
    from app.models.review import Review


class SentimentStatus(StrEnum):
    """Progress of an analysis."""

    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"


class SentimentLabel(StrEnum):
    """Sentiment assigned by the model."""

    POSITIVE = "positive"
    NEUTRAL = "neutral"
    NEGATIVE = "negative"


class SentimentAnalysis(CreatedAtMixin, Base):
    """The sentiment of exactly one feedback item, review, or form response."""

    __tablename__ = "sentiment_analyses"
    __table_args__ = (
        CheckConstraint(
            "num_nonnulls(feedback_id, review_id, response_id) = 1",
            name="exactly_one_target",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    feedback_id: Mapped[int | None] = mapped_column(
        ForeignKey("feedback.id", ondelete="CASCADE"), unique=True
    )
    review_id: Mapped[int | None] = mapped_column(
        ForeignKey("reviews.id", ondelete="CASCADE"), unique=True
    )
    response_id: Mapped[int | None] = mapped_column(
        ForeignKey("form_responses.id", ondelete="CASCADE"), unique=True
    )
    status: Mapped[SentimentStatus] = mapped_column(
        enum_type(SentimentStatus, "status"),
        default=SentimentStatus.PENDING,
        server_default=SentimentStatus.PENDING.value,
        index=True,
    )
    label: Mapped[SentimentLabel | None] = mapped_column(enum_type(SentimentLabel, "label"))
    score: Mapped[float | None]
    model: Mapped[str | None] = mapped_column(String(100))
    error_code: Mapped[str | None] = mapped_column(String(100))
    analyzed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    feedback: Mapped["Feedback | None"] = relationship(back_populates="sentiment")
    review: Mapped["Review | None"] = relationship(back_populates="sentiment")
    response: Mapped["FormResponse | None"] = relationship(back_populates="sentiment")
