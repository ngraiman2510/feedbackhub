"""Project request and response schemas. Owned by the Projects module."""

import re
from datetime import datetime
from typing import Annotated, TypeAlias

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    HttpUrl,
    StringConstraints,
    TypeAdapter,
    ValidationError,
    field_validator,
)
from pydantic_core import PydanticCustomError

from app.models import FormPurpose

NAME_MAX_LENGTH = 100
SLUG_MAX_LENGTH = 150
LOGO_URL_MAX_LENGTH = 2048

_SLUG_PATTERN = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
_HTTP_URL: TypeAdapter[HttpUrl] = TypeAdapter(HttpUrl)


def _reject_nul(value: str) -> str:
    """Reject the NUL character, which Postgres cannot store in text."""
    if "\x00" in value:
        raise PydanticCustomError("invalid_character", "Text contains an invalid character")
    return value


def _blank_to_none(value: str | None) -> str | None:
    """Treat blank optional text as not set."""
    return value or None


def _check_slug(value: str) -> str:
    """Allow only words of lowercase letters and numbers joined by single hyphens."""
    if not _SLUG_PATTERN.fullmatch(value):
        raise PydanticCustomError(
            "invalid_slug",
            "Use lowercase letters, numbers, and single hyphens between them",
        )
    return value


def _check_logo_url(value: str | None) -> str | None:
    """Accept only http and https, and return the normalized URL that browsers will load."""
    if value is None:
        return None
    try:
        url = str(_HTTP_URL.validate_python(value))
    except ValidationError:
        raise PydanticCustomError(
            "invalid_logo_url", "Enter a full web address starting with http:// or https://"
        ) from None
    # Normalizing can make the URL longer, for example by encoding spaces.
    if len(url) > LOGO_URL_MAX_LENGTH:
        raise PydanticCustomError(
            "logo_url_too_long",
            "The logo address is too long (maximum {max_length} characters)",
            {"max_length": LOGO_URL_MAX_LENGTH},
        )
    return url


_Text: TypeAlias = Annotated[
    str, StringConstraints(strip_whitespace=True), AfterValidator(_reject_nul)
]
ProjectName: TypeAlias = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=NAME_MAX_LENGTH),
    AfterValidator(_reject_nul),
]
ProjectSlug: TypeAlias = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=SLUG_MAX_LENGTH),
    AfterValidator(_check_slug),
]
OptionalText: TypeAlias = Annotated[_Text | None, AfterValidator(_blank_to_none)]
LogoUrl: TypeAlias = Annotated[OptionalText, AfterValidator(_check_logo_url)]


class ProjectCreate(BaseModel):
    """Body for creating a project. The server generates the slug."""

    name: ProjectName
    description: OptionalText = None
    logo_url: LogoUrl = None
    is_public: bool = False


class ProjectUpdate(BaseModel):
    """Body for a partial update. Read it with `model_dump(exclude_unset=True)`."""

    name: ProjectName | None = None
    slug: ProjectSlug | None = None
    description: OptionalText = None
    logo_url: LogoUrl = None
    is_public: bool | None = None

    @field_validator("name", "slug", "is_public")
    @classmethod
    def _reject_null(cls, value: str | bool | None) -> str | bool:
        """Reject an explicit null. Validators do not run for omitted fields."""
        if value is None:
            raise PydanticCustomError("null_not_allowed", "This field can't be null")
        return value


class ProjectResponse(BaseModel):
    """A project, as its owner sees it."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: str | None
    logo_url: str | None
    is_public: bool
    created_at: datetime
    updated_at: datetime | None


class PublicFormLink(BaseModel):
    """An active form listed on the public project page."""

    model_config = ConfigDict(from_attributes=True)

    title: str
    description: str | None
    slug: str
    purpose: FormPurpose


class PublicReview(BaseModel):
    """An approved review shown on the public project page."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    rating: int
    comment: str
    reviewer_name: str | None
    created_at: datetime


class PublicProjectResponse(BaseModel):
    """The public project page. Never add ids, owner details, or emails here."""

    name: str
    slug: str
    description: str | None
    logo_url: str | None
    forms: list[PublicFormLink]
    reviews: list[PublicReview]
