"""Shared FastAPI dependencies. Owned by the Auth module."""

from typing import Annotated, TypeAlias

from fastapi import Depends
from fastapi.concurrency import run_in_threadpool
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.auth.jwt import decode_user_id
from app.database import get_db
from app.exceptions import UnauthorizedError
from app.models import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

DbSession: TypeAlias = Annotated[Session, Depends(get_db)]


async def get_current_user(token: Annotated[str, Depends(oauth2_scheme)], db: DbSession) -> User:
    """Return the active user for the bearer access token.

    Raises UnauthorizedError if the token is invalid or the user is missing or inactive.
    """
    user_id = decode_user_id(token, "access")
    if user_id is None:
        raise UnauthorizedError()
    user = await run_in_threadpool(db.get, User, user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError()
    return user


CurrentUser: TypeAlias = Annotated[User, Depends(get_current_user)]
