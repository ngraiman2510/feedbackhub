"""Public project page, under /public/projects. No login."""

from fastapi import APIRouter

from app.dependencies import DbSession
from app.schemas.project import PublicProjectResponse
from app.services import project_service

router = APIRouter(prefix="/public/projects", tags=["public"])


@router.get("/{slug}")
def get_public_project(slug: str, db: DbSession) -> PublicProjectResponse:
    """Get a public project with its active forms and newest approved reviews."""
    return project_service.get_public_project(db, slug)
