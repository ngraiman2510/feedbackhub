"""Form endpoints. Declare full paths: /projects/{project_id}/forms and /forms/{form_id}..."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status

from app.dependencies import CurrentUser, DbSession
from app.schemas.common import Page, PageParams
from app.schemas.form import FormCreate, FormDetail, FormListItem, FormResponseOut, FormUpdate
from app.services import form_service, qr_service

router = APIRouter(tags=["forms"])


@router.get("/projects/{project_id}/forms")
def list_forms(
    project_id: int,
    db: DbSession,
    user: CurrentUser,
    params: Annotated[PageParams, Depends()],
) -> Page[FormListItem]:
    """List a project's forms with their response counts, newest first."""
    return form_service.list_forms(db, project_id, user.id, params)


@router.post("/projects/{project_id}/forms", status_code=status.HTTP_201_CREATED)
def create_form(project_id: int, data: FormCreate, db: DbSession, user: CurrentUser) -> FormDetail:
    """Create a form. The fields its purpose needs are added automatically."""
    return form_service.create_form(db, project_id, user.id, data)


@router.get("/forms/{form_id}")
def get_form(form_id: int, db: DbSession, user: CurrentUser) -> FormDetail:
    """Return a form with its fields."""
    return form_service.get_form(db, form_id, user.id)


@router.put("/forms/{form_id}")
def update_form(form_id: int, data: FormUpdate, db: DbSession, user: CurrentUser) -> FormDetail:
    """Update a form. When `fields` is sent, it replaces the whole list."""
    return form_service.update_form(db, form_id, user.id, data)


@router.delete("/forms/{form_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_form(form_id: int, db: DbSession, user: CurrentUser) -> None:
    """Delete a form and its responses, keeping the feedback and reviews they created."""
    form_service.delete_form(db, form_id, user.id)


@router.get(
    "/forms/{form_id}/qr",
    response_class=Response,
    responses={200: {"content": {"image/png": {}, "image/svg+xml": {}}}},
)
def download_qr(
    form_id: int,
    db: DbSession,
    user: CurrentUser,
    image_format: Annotated[qr_service.QRFormat, Query(alias="format")] = "png",
) -> Response:
    """Download a QR code that opens the public form."""
    form = form_service.get_owned_form(db, form_id, user.id)
    image = qr_service.generate_qr(form_service.public_url(form), form.title, image_format)
    return Response(
        image.content,
        media_type=image.media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{image.filename}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/forms/{form_id}/responses")
def list_responses(
    form_id: int,
    db: DbSession,
    user: CurrentUser,
    params: Annotated[PageParams, Depends()],
) -> Page[FormResponseOut]:
    """List a form's responses with their answers and sentiment, newest first."""
    return form_service.list_responses(db, form_id, user.id, params)
