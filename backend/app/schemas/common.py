"""Schemas and types shared by every module."""

from typing import Annotated, Generic, TypeAlias, TypeVar

from fastapi import Query
from pydantic import BaseModel, ConfigDict

from app.models import SentimentLabel, SentimentStatus

T = TypeVar("T")

# The value of one form answer: text, or a whole number for ratings.
AnswerValue: TypeAlias = str | int


class ErrorResponse(BaseModel):
    """The body of every error except 422 validation errors."""

    detail: str
    code: str


class SentimentSummary(BaseModel):
    """Sentiment shown on feedback, review, and response items."""

    model_config = ConfigDict(from_attributes=True)

    status: SentimentStatus
    label: SentimentLabel | None = None
    score: float | None = None


class Page(BaseModel, Generic[T]):
    """One page of a list."""

    items: list[T]
    total: int
    page: int
    page_size: int


class PageParams:
    """Pagination query parameters. Use as `params: Annotated[PageParams, Depends()]`."""

    def __init__(
        self,
        page: Annotated[int, Query(ge=1, le=1_000_000)] = 1,
        page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    ) -> None:
        self.page = page
        self.page_size = page_size

    @property
    def offset(self) -> int:
        """Number of rows to skip."""
        return (self.page - 1) * self.page_size
