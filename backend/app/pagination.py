"""Pagination for SQLAlchemy queries."""

from typing import Any, TypeVar

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.schemas.common import PageParams

T = TypeVar("T")


def paginate(db: Session, stmt: Select[tuple[T]], params: PageParams) -> tuple[list[T], int]:
    """Return one page of a single-entity select, and the total number of matches.

    Give `stmt` an ORDER BY that ends with a unique column, so that pages don't overlap. Filter
    with `exists()` or `in_()` rather than joining a collection, which would repeat rows.
    """
    counted: Select[Any] = stmt.order_by(None)
    total = db.scalar(select(func.count()).select_from(counted.subquery())) or 0
    rows = db.scalars(stmt.limit(params.page_size).offset(params.offset)).unique().all()
    return list(rows), total
