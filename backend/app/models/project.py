"""Projects, which own forms, feedback, tags, and reviews."""

from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, Text, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.feedback import Feedback, Tag
    from app.models.form import Form
    from app.models.review import Review
    from app.models.user import User


class Project(TimestampMixin, Base):
    """A product or service that a user collects feedback for."""

    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    slug: Mapped[str] = mapped_column(String(150), unique=True)
    description: Mapped[str | None] = mapped_column(Text)
    logo_url: Mapped[str | None] = mapped_column(String(2048))
    is_public: Mapped[bool] = mapped_column(default=False, server_default=false())

    user: Mapped["User"] = relationship(back_populates="projects")
    forms: Mapped[list["Form"]] = relationship(
        back_populates="project", cascade="all, delete-orphan", passive_deletes=True
    )
    feedback_items: Mapped[list["Feedback"]] = relationship(
        back_populates="project", cascade="all, delete-orphan", passive_deletes=True
    )
    tags: Mapped[list["Tag"]] = relationship(
        back_populates="project", cascade="all, delete-orphan", passive_deletes=True
    )
    reviews: Mapped[list["Review"]] = relationship(
        back_populates="project", cascade="all, delete-orphan", passive_deletes=True
    )
