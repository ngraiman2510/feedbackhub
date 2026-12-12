"""Project endpoints, under /projects."""

from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.dependencies import CurrentUser, DbSession
from app.schemas.common import Page, PageParams
from app.schemas.project import ProjectCreate, ProjectResponse, ProjectUpdate
from app.services import project_service

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("")
def list_projects(
    params: Annotated[PageParams, Depends()], user: CurrentUser, db: DbSession
) -> Page[ProjectResponse]:
    """List the current user's projects, newest first."""
    projects, total = project_service.list_projects(db, user.id, params)
    return Page[ProjectResponse](
        items=[ProjectResponse.model_validate(project) for project in projects],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def create_project(data: ProjectCreate, user: CurrentUser, db: DbSession) -> ProjectResponse:
    """Create a project."""
    return ProjectResponse.model_validate(project_service.create_project(db, user.id, data))


@router.get("/{project_id}")
def get_project(project_id: int, user: CurrentUser, db: DbSession) -> ProjectResponse:
    """Get one of the current user's projects."""
    return ProjectResponse.model_validate(
        project_service.get_owned_project(db, project_id, user.id)
    )


@router.put("/{project_id}")
def update_project(
    project_id: int, data: ProjectUpdate, user: CurrentUser, db: DbSession
) -> ProjectResponse:
    """Update the fields that are sent, and leave the rest unchanged."""
    return ProjectResponse.model_validate(
        project_service.update_project(db, project_id, user.id, data)
    )


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: int, user: CurrentUser, db: DbSession) -> None:
    """Delete a project and everything in it."""
    project_service.delete_project(db, project_id, user.id)
