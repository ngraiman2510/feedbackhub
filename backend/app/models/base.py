"""Timestamp mixins and the enum column helper shared by the models."""

from datetime import datetime
from enum import StrEnum

from sqlalchemy import DateTime, Enum, func
from sqlalchemy.orm import Mapped, mapped_column


class CreatedAtMixin:
    """Adds a timezone-aware `created_at` set by the database."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), sort_order=100
    )


class TimestampMixin(CreatedAtMixin):
    """Adds `created_at` and an `updated_at` refreshed on every ORM update."""

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        sort_order=101,
    )


def _enum_values(enum_class: type[StrEnum]) -> list[str]:
    """Return the stored values of an enum, rather than its member names."""
    return [member.value for member in enum_class]


def enum_type(enum_class: type[StrEnum], name: str) -> Enum:
    """Build a VARCHAR column type with a check constraint for a string enum.

    `name` becomes the last part of the constraint name: `ck_<table>_<name>`.
    """
    return Enum(
        enum_class,
        name=name,
        native_enum=False,
        create_constraint=True,
        validate_strings=True,
        length=32,
        values_callable=_enum_values,
    )
