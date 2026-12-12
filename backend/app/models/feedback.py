"""Feedback items and the tags that organize them."""

from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import (
    Column,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin, enum_type

if TYPE_CHECKING:
    from app.models.form import FormResponse
    from app.models.project import Project
    from app.models.sentiment import SentimentAnalysis


class FeedbackCategory(StrEnum):
    """Kinds of feedback."""

    FEATURE = "feature"
    BUG = "bug"
    IMPROVEMENT = "improvement"


class FeedbackStatus(StrEnum):
    """Stages a feedback item moves through."""

    NEW = "new"
    UNDER_REVIEW = "under_review"
    PLANNED = "planned"
    IN_PROGRESS = "in_progress"
    SHIPPED = "shipped"
    DECLINED = "declined"


feedback_tags = Table(
    "feedback_tags",
    Base.metadata,
    Column(
        "feedback_id",
        Integer,
        ForeignKey("feedback.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "tag_id",
        Integer,
        ForeignKey("tags.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    ),
)


class Feedback(TimestampMixin, Base):
    """A feedback item, created from a form response or added manually."""

    __tablename__ = "feedback"
    # These indexes also serve lookups by project_id alone.
    __table_args__ = (
        Index(None, "project_id", "status"),
        Index(None, "project_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    response_id: Mapped[int | None] = mapped_column(
        ForeignKey("form_responses.id", ondelete="SET NULL"), unique=True
    )
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text)
    category: Mapped[FeedbackCategory] = mapped_column(enum_type(FeedbackCategory, "category"))
    status: Mapped[FeedbackStatus] = mapped_column(
        enum_type(FeedbackStatus, "status"),
        default=FeedbackStatus.NEW,
        server_default=FeedbackStatus.NEW.value,
    )
    submitter_name: Mapped[str | None] = mapped_column(String(100))
    submitter_email: Mapped[str | None] = mapped_column(String(320))
    merged_into_id: Mapped[int | None] = mapped_column(
        ForeignKey("feedback.id", ondelete="SET NULL"), index=True
    )

    project: Mapped["Project"] = relationship(back_populates="feedback_items")
    response: Mapped["FormResponse | None"] = relationship(back_populates="feedback")
    tags: Mapped[list["Tag"]] = relationship(
        secondary=feedback_tags,
        back_populates="feedback_items",
        passive_deletes=True,
        order_by="Tag.name",
    )
    merged_into: Mapped["Feedback | None"] = relationship(
        back_populates="merged_items", remote_side="Feedback.id"
    )
    merged_items: Mapped[list["Feedback"]] = relationship(
        back_populates="merged_into", passive_deletes=True
    )
    sentiment: Mapped["SentimentAnalysis | None"] = relationship(
        back_populates="feedback", cascade="all", passive_deletes=True
    )


class Tag(Base):
    """A label for feedback, unique within a project."""

    __tablename__ = "tags"
    # The unique index also serves lookups by project_id alone.
    __table_args__ = (UniqueConstraint("project_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(50))

    project: Mapped["Project"] = relationship(back_populates="tags")
    feedback_items: Mapped[list["Feedback"]] = relationship(
        secondary=feedback_tags, back_populates="tags", passive_deletes=True
    )
