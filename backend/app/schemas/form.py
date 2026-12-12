"""Request and response bodies for forms, responses, and the public form."""

from datetime import datetime
from typing import Annotated, TypeAlias

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    StrictInt,
    StringConstraints,
    WithJsonSchema,
    field_validator,
    model_validator,
)

from app.models import FieldType, FormPurpose
from app.schemas.common import AnswerValue, SentimentSummary

MAX_FIELDS = 50
MIN_OPTIONS = 2
MAX_OPTIONS = 20


def is_storable(text: str) -> bool:
    """Whether Postgres can store the text: no NUL characters or unpaired surrogates."""
    return "\x00" not in text and not any("\ud800" <= char <= "\udfff" for char in text)


def _check_storable(value: str) -> str:
    """Reject text that would cause a database error."""
    if not is_storable(value):
        raise ValueError("Text contains characters that can't be saved")
    return value


def _blank_to_none(value: object) -> object:
    """Treat blank text as not provided."""
    return None if isinstance(value, str) and not value.strip() else value


Title: TypeAlias = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    AfterValidator(_check_storable),
]
Label: TypeAlias = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=255),
    AfterValidator(_check_storable),
]
Option: TypeAlias = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=100),
    AfterValidator(_check_storable),
]
Description: TypeAlias = Annotated[
    Annotated[
        str,
        StringConstraints(strip_whitespace=True, max_length=5000),
        AfterValidator(_check_storable),
    ]
    | None,
    BeforeValidator(_blank_to_none),
]
SubmitterName: TypeAlias = Annotated[
    Annotated[
        str,
        StringConstraints(strip_whitespace=True, max_length=100),
        AfterValidator(_check_storable),
    ]
    | None,
    BeforeValidator(_blank_to_none),
]
SubmitterEmail: TypeAlias = Annotated[EmailStr | None, BeforeValidator(_blank_to_none)]


class FieldInput(BaseModel):
    """A field sent by the form builder. `id` is set when it updates an existing field."""

    id: StrictInt | None = None
    label: Label
    field_type: FieldType
    options: list[Option] | None = None
    is_required: bool

    @model_validator(mode="after")
    def _check_options(self) -> "FieldInput":
        """Require options for multiple choice, and none for every other type."""
        if self.field_type is not FieldType.MULTIPLE_CHOICE:
            if self.options:
                raise ValueError("Only multiple choice fields can have options")
            self.options = None
            return self
        options = self.options or []
        if not MIN_OPTIONS <= len(options) <= MAX_OPTIONS:
            raise ValueError(f"Multiple choice fields need {MIN_OPTIONS} to {MAX_OPTIONS} options")
        if len(set(options)) != len(options):
            raise ValueError("Options must be unique")
        return self


class FormCreate(BaseModel):
    """A new form. `fields` holds only the extra fields, not the purpose's own."""

    title: Title
    description: Description = None
    purpose: FormPurpose
    fields: list[FieldInput] = Field(max_length=MAX_FIELDS)


class FormUpdate(BaseModel):
    """A partial update. `fields`, when sent, is the complete list in order."""

    title: Title | None = None
    description: Description = None
    is_active: bool | None = None
    fields: list[FieldInput] | None = Field(default=None, max_length=MAX_FIELDS)

    @field_validator("title", "is_active", "fields", mode="before")
    @classmethod
    def _check_storablel(cls, value: object) -> object:
        """Allow leaving these out, but not clearing them. Defaults skip this check."""
        if value is None:
            raise ValueError("This can't be null")
        return value


class FormFieldOut(BaseModel):
    """An active field, as its owner sees it."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    field_type: FieldType
    options: list[str] | None
    is_required: bool
    position: int
    system_key: str | None


class FormListItem(BaseModel):
    """A form without its fields."""

    id: int
    project_id: int
    title: str
    description: str | None
    slug: str
    purpose: FormPurpose
    is_active: bool
    public_url: str
    response_count: int
    created_at: datetime
    updated_at: datetime | None


class FormDetail(FormListItem):
    """A form with its active fields."""

    fields: list[FormFieldOut]


class AnswerOut(BaseModel):
    """One answer, with the current label of its field, which may be archived."""

    field_id: int
    label: str
    field_type: FieldType
    value: AnswerValue


class FormResponseOut(BaseModel):
    """One submission, as the form's owner sees it."""

    id: int
    submitter_name: str | None
    submitter_email: str | None
    submitted_at: datetime
    sentiment: SentimentSummary | None
    answers: list[AnswerOut]


class PublicFormField(BaseModel):
    """A field, as a customer sees it."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    field_type: FieldType
    options: list[str] | None
    is_required: bool
    system_key: str | None


class PublicForm(BaseModel):
    """An active form, as a customer sees it."""

    title: str
    description: str | None
    slug: str
    purpose: FormPurpose
    project_name: str
    project_logo_url: str | None
    fields: list[PublicFormField]


class AnswerInput(BaseModel):
    """One submitted answer.

    `value` accepts anything here. The service checks it against the field, so that every
    mistake gets an INVALID_ANSWER error that names the field.
    """

    field_id: StrictInt
    value: Annotated[object, WithJsonSchema({"anyOf": [{"type": "string"}, {"type": "integer"}]})]


class SubmissionCreate(BaseModel):
    """A customer's submission. `website` is a honeypot that people never see."""

    submitter_name: SubmitterName = None
    submitter_email: SubmitterEmail = None
    website: str | None = None
    answers: list[AnswerInput] = Field(max_length=MAX_FIELDS)


class SubmissionResult(BaseModel):
    """Confirmation shown to the customer."""

    message: str
