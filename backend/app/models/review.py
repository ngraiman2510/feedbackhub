"""Customer reviews, which are moderated before they become public."""

from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import CreatedAtMixin, enum_type

if TYPE_CHECKING:
    from app.models.form import FormResponse
    from app.models.project import Project
    from app.models.sentiment import SentimentAnalysis


class ReviewStatus(StrEnum):
    """Moderation states. Only approved reviews are public."""

    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class Review(CreatedAtMixin, Base):
    """A customer review with a rating from 1 to 5."""

    __tablename__ = "reviews"
    # The indexes also serve lookups by project_id alone.
    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name="rating_range"),
        Index(None, "project_id", "status"),
        Index(None, "project_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    response_id: Mapped[int | None] = mapped_column(
        ForeignKey("form_responses.id", ondelete="SET NULL"), unique=True
    )
    rating: Mapped[int]
    comment: Mapped[str] = mapped_column(Text)
    reviewer_name: Mapped[str | None] = mapped_column(String(100))
    status: Mapped[ReviewStatus] = mapped_column(
        enum_type(ReviewStatus, "status"),
        default=ReviewStatus.PENDING,
        server_default=ReviewStatus.PENDING.value,
    )

    project: Mapped["Project"] = relationship(back_populates="reviews")
    response: Mapped["FormResponse | None"] = relationship(back_populates="review")
    sentiment: Mapped["SentimentAnalysis | None"] = relationship(
        back_populates="review", cascade="all", passive_deletes=True
    )
