"""Form logic. Owned by the Forms module."""

import secrets
import string
from typing import TypedDict

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session, contains_eager, joinedload, selectinload

from app.config import settings
from app.exceptions import BadRequestError, ConflictError, NotFoundError
from app.models import (
    Feedback,
    FeedbackCategory,
    FieldType,
    Form,
    FormAnswer,
    FormField,
    FormPurpose,
    FormResponse,
    Project,
    Review,
    SentimentAnalysis,
)
from app.pagination import paginate
from app.schemas.common import AnswerValue, Page, PageParams, SentimentSummary
from app.schemas.form import (
    MAX_FIELDS,
    AnswerInput,
    AnswerOut,
    FieldInput,
    FormCreate,
    FormDetail,
    FormFieldOut,
    FormListItem,
    FormResponseOut,
    FormUpdate,
    PublicForm,
    PublicFormField,
    SubmissionCreate,
    is_storable,
)
from app.services import feedback_service, project_service, review_service, sentiment_service

SLUG_ALPHABET = string.ascii_lowercase + string.digits
SLUG_LENGTH = 16  # About 82 random bits.

TEXT_LIMITS: dict[FieldType, int] = {
    FieldType.SHORT_TEXT: 200,
    FieldType.LONG_TEXT: 5000,
    FieldType.EMAIL: 320,
}

_email_adapter: TypeAdapter[str] = TypeAdapter(EmailStr)


class SystemField(TypedDict):
    """A field that a form's purpose depends on."""

    system_key: str
    label: str
    field_type: FieldType
    options: list[str] | None


SYSTEM_FIELDS: dict[FormPurpose, list[SystemField]] = {
    FormPurpose.FEEDBACK: [
        {
            "system_key": "title",
            "label": "Title",
            "field_type": FieldType.SHORT_TEXT,
            "options": None,
        },
        {
            "system_key": "description",
            "label": "Description",
            "field_type": FieldType.LONG_TEXT,
            "options": None,
        },
        {
            "system_key": "category",
            "label": "Category",
            "field_type": FieldType.MULTIPLE_CHOICE,
            "options": [category.value for category in FeedbackCategory],
        },
    ],
    FormPurpose.REVIEW: [
        {
            "system_key": "rating",
            "label": "Rating",
            "field_type": FieldType.RATING,
            "options": None,
        },
        {
            "system_key": "comment",
            "label": "Comment",
            "field_type": FieldType.LONG_TEXT,
            "options": None,
        },
    ],
    FormPurpose.SURVEY: [],
}


# --- Reading forms ---


def list_active_forms(db: Session, project_id: int) -> list[Form]:
    """Return the project's active forms, newest first. Used by the public project page."""
    stmt = (
        select(Form)
        .where(Form.project_id == project_id, Form.is_active)
        .order_by(Form.created_at.desc(), Form.id.desc())
    )
    return list(db.scalars(stmt))


def public_url(form: Form) -> str:
    """Return the link customers open to fill in the form."""
    return f"{settings.FRONTEND_URL}/f/{form.slug}"


def get_owned_form(db: Session, form_id: int, user_id: int, *, lock: bool = False) -> Form:
    """Return a form in one of the user's projects, optionally locking its row.

    Raises NotFoundError if it does not exist or belongs to someone else.
    """
    stmt = select(Form).join(Form.project).where(Form.id == form_id, Project.user_id == user_id)
    if lock:
        stmt = stmt.with_for_update(of=Form).execution_options(populate_existing=True)
    form = db.scalar(stmt)
    if form is None:
        raise NotFoundError("Form")
    return form


def _active_fields(form: Form) -> list[FormField]:
    """Return the form's current fields in order."""
    return [field for field in form.fields if not field.is_archived]


def _count_responses(db: Session, form_ids: list[int]) -> dict[int, int]:
    """Return the number of responses per form. Forms without any are left out."""
    stmt = (
        select(FormResponse.form_id, func.count())
        .where(FormResponse.form_id.in_(form_ids))
        .group_by(FormResponse.form_id)
    )
    return {form_id: count for form_id, count in db.execute(stmt)}


def _to_list_item(form: Form, response_count: int) -> FormListItem:
    """Build the list view of a form."""
    return FormListItem(
        id=form.id,
        project_id=form.project_id,
        title=form.title,
        description=form.description,
        slug=form.slug,
        purpose=form.purpose,
        is_active=form.is_active,
        public_url=public_url(form),
        response_count=response_count,
        created_at=form.created_at,
        updated_at=form.updated_at,
    )


def _to_detail(db: Session, form: Form) -> FormDetail:
    """Build the full view of a form."""
    item = _to_list_item(form, _count_responses(db, [form.id]).get(form.id, 0))
    fields = [FormFieldOut.model_validate(field) for field in _active_fields(form)]
    return FormDetail(**item.model_dump(), fields=fields)


def list_forms(
    db: Session, project_id: int, user_id: int, params: PageParams
) -> Page[FormListItem]:
    """Return one page of a project's forms, newest first."""
    project = project_service.get_owned_project(db, project_id, user_id)
    stmt = (
        select(Form)
        .where(Form.project_id == project.id)
        .order_by(Form.created_at.desc(), Form.id.desc())
    )
    forms, total = paginate(db, stmt, params)
    counts = _count_responses(db, [form.id for form in forms])
    return Page(
        items=[_to_list_item(form, counts.get(form.id, 0)) for form in forms],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


def get_form(db: Session, form_id: int, user_id: int) -> FormDetail:
    """Return one form with its fields."""
    return _to_detail(db, get_owned_form(db, form_id, user_id))


# --- Changing forms ---


def _check_field_count(purpose: FormPurpose, count: int) -> None:
    """Check the total number of fields, including the purpose's own."""
    if purpose is FormPurpose.SURVEY and count == 0:
        raise BadRequestError("A survey needs at least one field", "INVALID_FIELDS")
    if count > MAX_FIELDS:
        raise BadRequestError(f"A form can have at most {MAX_FIELDS} fields", "INVALID_FIELDS")


def _new_field(data: FieldInput, position: int) -> FormField:
    """Build a custom field."""
    return FormField(
        label=data.label,
        field_type=data.field_type,
        options=data.options,
        is_required=data.is_required,
        position=position,
    )


def create_form(db: Session, project_id: int, user_id: int, data: FormCreate) -> FormDetail:
    """Create a form with the fields its purpose needs, followed by the extra ones."""
    project = project_service.get_owned_project(db, project_id, user_id)
    system_fields = SYSTEM_FIELDS[data.purpose]
    _check_field_count(data.purpose, len(system_fields) + len(data.fields))

    fields = [
        FormField(**system_field, is_required=True, position=position)
        for position, system_field in enumerate(system_fields)
    ]
    fields += [
        _new_field(field, position) for position, field in enumerate(data.fields, len(fields))
    ]
    form = Form(
        project_id=project.id,
        title=data.title,
        description=data.description,
        purpose=data.purpose,
        slug="".join(secrets.choice(SLUG_ALPHABET) for _ in range(SLUG_LENGTH)),
        fields=fields,
    )
    db.add(form)
    db.commit()
    return _to_detail(db, form)


def update_form(db: Session, form_id: int, user_id: int, data: FormUpdate) -> FormDetail:
    """Apply a partial update.

    The form row stays locked until the commit, so two edits can't interleave and a submission
    can't add answers to a field that is being removed. Submissions take a shared lock.
    """
    try:
        form = get_owned_form(db, form_id, user_id, lock=True)
        changes = data.model_fields_set
        if "title" in changes and data.title is not None:
            form.title = data.title
        if "description" in changes:
            form.description = data.description
        if "is_active" in changes and data.is_active is not None:
            form.is_active = data.is_active
        if "fields" in changes and data.fields is not None:
            _replace_fields(db, form, data.fields)
        db.commit()
    except Exception:
        # Release the lock now, not when the request ends.
        db.rollback()
        raise
    return _to_detail(db, form)


def _replace_fields(db: Session, form: Form, inputs: list[FieldInput]) -> None:
    """Make the form's active fields match `inputs`, keeping fields that have answers."""
    _check_field_count(form.purpose, len(inputs))
    current = {field.id: field for field in _active_fields(form)}
    inputs_by_id = _match_inputs(current, inputs)
    _check_system_fields(current, inputs_by_id)

    answered = set(
        db.scalars(select(FormAnswer.field_id).where(FormAnswer.field_id.in_(current)).distinct())
    )
    for field_id, field in current.items():
        data = inputs_by_id.get(field_id)
        if data is None:
            if field_id in answered:
                field.is_archived = True
            else:
                form.fields.remove(field)
        elif data.field_type != field.field_type and field_id in answered:
            raise ConflictError(
                f'"{field.label}" already has answers, so its type can\'t change',
                "FIELD_HAS_ANSWERS",
            )

    for position, data in enumerate(inputs):
        if data.id is None:
            form.fields.append(_new_field(data, position))
            continue
        field = current[data.id]
        field.label = data.label
        field.field_type = data.field_type
        field.options = data.options
        field.is_required = data.is_required
        field.position = position

    # Changing only the fields would otherwise leave the form's own timestamp untouched.
    form.updated_at = func.now()


def _match_inputs(current: dict[int, FormField], inputs: list[FieldInput]) -> dict[int, FieldInput]:
    """Index the inputs that update existing fields, rejecting repeated and foreign ids."""
    matched: dict[int, FieldInput] = {}
    for data in inputs:
        if data.id is None:
            continue
        if data.id in matched:
            raise BadRequestError(f"Field {data.id} is listed twice", "INVALID_FIELDS")
        if data.id not in current:
            raise BadRequestError(f"Field {data.id} is not on this form", "INVALID_FIELDS")
        matched[data.id] = data
    return matched


def _check_system_fields(
    current: dict[int, FormField], inputs_by_id: dict[int, FieldInput]
) -> None:
    """Allow only the label and position of the purpose's own fields to change."""
    for field_id, field in current.items():
        if field.system_key is None:
            continue
        data = inputs_by_id.get(field_id)
        if data is None:
            raise BadRequestError(f'"{field.label}" can\'t be removed', "SYSTEM_FIELD")
        if (data.field_type, data.options, data.is_required) != (
            field.field_type,
            field.options,
            field.is_required,
        ):
            raise BadRequestError(
                f'Only the label of "{field.label}" can be changed', "SYSTEM_FIELD"
            )


def delete_form(db: Session, form_id: int, user_id: int) -> None:
    """Delete a form and its responses. Feedback and reviews made from them stay."""
    db.delete(get_owned_form(db, form_id, user_id))
    db.commit()


# --- Responses ---


def list_responses(
    db: Session, form_id: int, user_id: int, params: PageParams
) -> Page[FormResponseOut]:
    """Return one page of a form's responses, newest first."""
    form = get_owned_form(db, form_id, user_id)
    stmt = (
        select(FormResponse)
        .where(FormResponse.form_id == form.id)
        .order_by(FormResponse.submitted_at.desc(), FormResponse.id.desc())
        .options(
            selectinload(FormResponse.answers).joinedload(FormAnswer.field),
            joinedload(FormResponse.sentiment),
            joinedload(FormResponse.feedback).load_only(Feedback.id).joinedload(Feedback.sentiment),
            joinedload(FormResponse.review).load_only(Review.id).joinedload(Review.sentiment),
        )
    )
    responses, total = paginate(db, stmt, params)
    return Page(
        items=[_to_response_out(response) for response in responses],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


def _find_sentiment(response: FormResponse) -> SentimentAnalysis | None:
    """Return the analysis of the response, or of the feedback or review made from it."""
    for item in (response.feedback, response.review, response):
        if item is not None and item.sentiment is not None:
            return item.sentiment
    return None


def _to_response_out(response: FormResponse) -> FormResponseOut:
    """Build the owner's view of a response. Answers to archived fields come last."""
    sentiment = _find_sentiment(response)
    answers = sorted(
        response.answers,
        key=lambda answer: (answer.field.is_archived, answer.field.position, answer.field_id),
    )
    return FormResponseOut(
        id=response.id,
        submitter_name=response.submitter_name,
        submitter_email=response.submitter_email,
        submitted_at=response.submitted_at,
        sentiment=SentimentSummary.model_validate(sentiment) if sentiment else None,
        answers=[
            AnswerOut(
                field_id=answer.field_id,
                label=answer.field.label,
                field_type=answer.field.field_type,
                value=answer.value,
            )
            for answer in answers
        ],
    )


# --- The public form ---


def _check_slug(slug: str) -> None:
    """Return 404, rather than a database error, for a slug that Postgres can't compare."""
    if not is_storable(slug):
        raise NotFoundError("Form")


def get_public_form(db: Session, slug: str) -> PublicForm:
    """Return an active form for customers. Inactive forms look the same as missing ones."""
    _check_slug(slug)
    form = db.scalar(
        select(Form)
        .join(Form.project)
        .options(contains_eager(Form.project))
        .where(Form.slug == slug, Form.is_active)
    )
    if form is None:
        raise NotFoundError("Form")
    return PublicForm(
        title=form.title,
        description=form.description,
        slug=form.slug,
        purpose=form.purpose,
        project_name=form.project.name,
        project_logo_url=form.project.logo_url,
        fields=[PublicFormField.model_validate(field) for field in _active_fields(form)],
    )


def submit_response(db: Session, slug: str, data: SubmissionCreate) -> int | None:
    """Save a submission and everything created from it in one transaction.

    Returns the id of the pending sentiment analysis for the caller to schedule, or None if
    there is nothing to analyze.
    """
    _check_slug(slug)
    try:
        analysis_id = _save_submission(db, slug, data)
        # Nothing may query after this commit: it returns the connection to the pool, so the
        # request doesn't hold one while the background analysis runs.
        db.commit()
    except Exception:
        db.rollback()
        raise
    return analysis_id


def _save_submission(db: Session, slug: str, data: SubmissionCreate) -> int | None:
    """Validate a submission and flush its rows without committing."""
    # The shared lock lets customers submit at the same time, but makes edits wait.
    form = db.scalar(
        select(Form).where(Form.slug == slug, Form.is_active).with_for_update(read=True)
    )
    if form is None:
        raise NotFoundError("Form")
    if data.website and data.website.strip():
        # A bot filled in the honeypot. Pretend that it worked.
        return None

    fields = _active_fields(form)
    answers = _validate_answers(fields, data.answers)
    response = FormResponse(
        form=form,
        submitter_name=data.submitter_name,
        submitter_email=data.submitter_email,
        answers=[
            FormAnswer(field=field, value=answers[field.id])
            for field in fields
            if field.id in answers
        ],
    )
    db.add(response)
    db.flush()

    values = {
        field.system_key: answers[field.id]
        for field in fields
        if field.system_key is not None and field.id in answers
    }
    analysis = _create_records(db, form, response, values)
    db.flush()
    return analysis.id if analysis is not None else None


def _create_records(
    db: Session, form: Form, response: FormResponse, values: dict[str, AnswerValue]
) -> SentimentAnalysis | None:
    """Create what the form's purpose calls for, and queue its sentiment analysis."""
    if form.purpose is FormPurpose.FEEDBACK:
        feedback = feedback_service.create_feedback_from_response(
            db, form.project_id, response, values
        )
        return sentiment_service.queue_analysis(db, feedback=feedback)
    if form.purpose is FormPurpose.REVIEW:
        review = review_service.create_review_from_response(db, form.project_id, response, values)
        return sentiment_service.queue_analysis(db, review=review)
    return sentiment_service.queue_analysis(db, response=response)


def _validate_answers(
    fields: list[FormField], answers: list[AnswerInput]
) -> dict[int, AnswerValue]:
    """Check answers against the form's active fields, and return clean values by field id."""
    fields_by_id = {field.id: field for field in fields}
    seen: set[int] = set()
    values: dict[int, AnswerValue] = {}
    for answer in answers:
        field = fields_by_id.get(answer.field_id)
        if field is None:
            raise BadRequestError(
                "This form has changed. Please reload the page and try again.", "INVALID_ANSWER"
            )
        if field.id in seen:
            raise _invalid_answer(field, "was answered twice")
        seen.add(field.id)
        value = _clean_value(field, answer.value)
        if value is not None:
            values[field.id] = value
    for field in fields:
        if field.is_required and field.id not in values:
            raise _invalid_answer(field, "is required")
    return values


def _invalid_answer(field: FormField, problem: str) -> BadRequestError:
    """Build an INVALID_ANSWER error that names the field."""
    return BadRequestError(f'"{field.label}" {problem}', "INVALID_ANSWER")


def _clean_value(field: FormField, value: object) -> AnswerValue | None:
    """Return the value to store, or None if it is blank, which counts as unanswered."""
    if isinstance(value, str) and not value.strip():
        return None
    if field.field_type is FieldType.RATING:
        # bool is a subclass of int, so True would otherwise pass as 1.
        if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= 5:
            raise _invalid_answer(field, "must be a whole number from 1 to 5")
        return value

    if not isinstance(value, str):
        raise _invalid_answer(field, "must be text")
    text = value.strip()
    if field.field_type is FieldType.MULTIPLE_CHOICE:
        if text not in (field.options or []):
            raise _invalid_answer(field, "must be one of the listed options")
        return text
    limit = TEXT_LIMITS[field.field_type]
    if len(text) > limit:
        raise _invalid_answer(field, f"must be at most {limit:,} characters")
    if field.field_type is FieldType.EMAIL:
        try:
            return _email_adapter.validate_python(text)
        except ValidationError:
            raise _invalid_answer(field, "must be a valid email address") from None
    if not is_storable(text):
        raise _invalid_answer(field, "contains characters that can't be saved")
    return text
