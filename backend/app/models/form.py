"""Forms, their fields, and the responses customers submit."""

from datetime import datetime
from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import (
    JSON,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    false,
    func,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin, enum_type

if TYPE_CHECKING:
    from app.models.feedback import Feedback
    from app.models.project import Project
    from app.models.review import Review
    from app.models.sentiment import SentimentAnalysis


class FormPurpose(StrEnum):
    """What a form collects, which decides the records a submission creates."""

    FEEDBACK = "feedback"
    REVIEW = "review"
    SURVEY = "survey"


class FieldType(StrEnum):
    """Input types available in the form builder."""

    SHORT_TEXT = "short_text"
    LONG_TEXT = "long_text"
    RATING = "rating"
    MULTIPLE_CHOICE = "multiple_choice"
    EMAIL = "email"


class Form(TimestampMixin, Base):
    """A shareable form that customers fill in without an account."""

    __tablename__ = "forms"

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    slug: Mapped[str] = mapped_column(String(64), unique=True)
    purpose: Mapped[FormPurpose] = mapped_column(enum_type(FormPurpose, "purpose"))
    is_active: Mapped[bool] = mapped_column(default=True, server_default=true())

    project: Mapped["Project"] = relationship(back_populates="forms")
    fields: Mapped[list["FormField"]] = relationship(
        back_populates="form",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="(FormField.position, FormField.id)",
    )
    responses: Mapped[list["FormResponse"]] = relationship(
        back_populates="form", cascade="all, delete-orphan", passive_deletes=True
    )


class FormField(Base):
    """One question on a form. Archived fields keep their earlier answers."""

    __tablename__ = "form_fields"

    id: Mapped[int] = mapped_column(primary_key=True)
    form_id: Mapped[int] = mapped_column(ForeignKey("forms.id", ondelete="CASCADE"), index=True)
    label: Mapped[str] = mapped_column(String(255))
    field_type: Mapped[FieldType] = mapped_column(enum_type(FieldType, "field_type"))
    options: Mapped[list[str] | None] = mapped_column(JSON(none_as_null=True))
    is_required: Mapped[bool] = mapped_column(default=False, server_default=false())
    position: Mapped[int]
    system_key: Mapped[str | None] = mapped_column(String(50))
    is_archived: Mapped[bool] = mapped_column(default=False, server_default=false())

    form: Mapped["Form"] = relationship(back_populates="fields")
    answers: Mapped[list["FormAnswer"]] = relationship(
        back_populates="field", cascade="all", passive_deletes=True
    )


class FormResponse(Base):
    """One submission of a form.

    Deleting a response keeps the feedback or review created from it.
    """

    __tablename__ = "form_responses"
    # This index also serves lookups by form_id alone.
    __table_args__ = (Index(None, "form_id", "submitted_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    form_id: Mapped[int] = mapped_column(ForeignKey("forms.id", ondelete="CASCADE"))
    submitter_name: Mapped[str | None] = mapped_column(String(100))
    submitter_email: Mapped[str | None] = mapped_column(String(320))
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    form: Mapped["Form"] = relationship(back_populates="responses")
    answers: Mapped[list["FormAnswer"]] = relationship(
        back_populates="response", cascade="all, delete-orphan", passive_deletes=True
    )
    feedback: Mapped["Feedback | None"] = relationship(
        back_populates="response", passive_deletes=True
    )
    review: Mapped["Review | None"] = relationship(back_populates="response", passive_deletes=True)
    sentiment: Mapped["SentimentAnalysis | None"] = relationship(
        back_populates="response", cascade="all", passive_deletes=True
    )


class FormAnswer(Base):
    """The answer to one field in a response."""

    __tablename__ = "form_answers"
    # The unique index also serves lookups by response_id alone.
    __table_args__ = (UniqueConstraint("response_id", "field_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    response_id: Mapped[int] = mapped_column(ForeignKey("form_responses.id", ondelete="CASCADE"))
    field_id: Mapped[int] = mapped_column(
        ForeignKey("form_fields.id", ondelete="CASCADE"), index=True
    )
    value: Mapped[str | int] = mapped_column(JSON(none_as_null=True))

    response: Mapped["FormResponse"] = relationship(back_populates="answers")
    field: Mapped["FormField"] = relationship(back_populates="answers")
