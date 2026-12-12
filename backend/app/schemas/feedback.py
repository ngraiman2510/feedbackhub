"""Request and response shapes for feedback."""

from datetime import datetime
from typing import Annotated, Any

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    StringConstraints,
    field_validator,
)

from app.models import FeedbackCategory, FeedbackStatus, SentimentLabel, Tag
from app.schemas.common import SentimentSummary

MAX_TAGS = 20


def tag_key(name: str) -> str:
    """Return the form of a tag name used to compare tags, which ignores case."""
    return name.strip().casefold()


def _reject_nul(value: str) -> str:
    """Reject NUL characters, which PostgreSQL text columns can't store."""
    if "\x00" in value:
        raise ValueError("Text can't contain NUL characters")
    return value


def _blank_to_none(value: Any) -> Any:
    """Treat a blank optional value as missing."""
    return None if isinstance(value, str) and not value.strip() else value


def _unique_tags(names: list[str]) -> list[str]:
    """Collapse names that differ only by case, keeping the first spelling, and check the limit."""
    unique: dict[str, str] = {}
    for name in names:
        unique.setdefault(tag_key(name), name)
    if len(unique) > MAX_TAGS:
        raise ValueError(f"An item can have at most {MAX_TAGS} tags")
    return list(unique.values())


def _tag_name(value: Any) -> Any:
    """Read the name of a Tag row."""
    return value.name if isinstance(value, Tag) else value


Title = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    AfterValidator(_reject_nul),
]
# The same limit as a long text answer on a form.
Description = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=5000),
    AfterValidator(_reject_nul),
]
SubmitterName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=100),
    AfterValidator(_reject_nul),
]
TagName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=50),
    AfterValidator(_reject_nul),
]
TagNames = Annotated[list[TagName], AfterValidator(_unique_tags)]
# A search or tag typed into a filter. It may be blank, which means no filter.
FilterText = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=200),
    AfterValidator(_reject_nul),
]


class FeedbackCreate(BaseModel):
    """Feedback added by the project owner."""

    title: Title
    description: Description | None = None
    category: FeedbackCategory
    status: FeedbackStatus = FeedbackStatus.NEW
    tags: TagNames = []
    submitter_name: Annotated[SubmitterName | None, BeforeValidator(_blank_to_none)] = None
    submitter_email: Annotated[EmailStr | None, BeforeValidator(_blank_to_none)] = None


class FeedbackUpdate(BaseModel):
    """A partial update. Omitted fields stay unchanged; only `description` can be cleared."""

    title: Title | None = None
    description: Description | None = None
    category: FeedbackCategory | None = None
    status: FeedbackStatus | None = None
    tags: TagNames | None = None

    @field_validator("title", "category", "status", "tags", mode="before")
    @classmethod
    def _reject_null(cls, value: Any) -> Any:
        """Reject an explicit null. This does not run for omitted fields."""
        if value is None:
            raise ValueError("This field can't be null")
        return value


class FeedbackMerge(BaseModel):
    """The item to merge into."""

    target_id: int


class FeedbackFilters(BaseModel):
    """Filters for the feedback list. Those set are combined with AND."""

    search: str | None = None
    status: FeedbackStatus | None = None
    category: FeedbackCategory | None = None
    tag: str | None = None
    sentiment: SentimentLabel | None = None


class FeedbackOut(BaseModel):
    """A feedback item in a list."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    title: str
    description: str
    category: FeedbackCategory
    status: FeedbackStatus
    tags: list[Annotated[str, BeforeValidator(_tag_name)]]
    submitter_name: str | None
    submitter_email: str | None
    merged_into_id: int | None
    merged_count: int = 0
    sentiment: SentimentSummary | None
    created_at: datetime
    updated_at: datetime | None


class MergedItem(BaseModel):
    """An item that was merged into another."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    created_at: datetime


class FeedbackDetail(FeedbackOut):
    """A feedback item with the items merged into it, newest first."""

    merged_items: list[MergedItem]
