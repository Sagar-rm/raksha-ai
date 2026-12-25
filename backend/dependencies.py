"""Authentication dependencies: current user and role-based authorization."""
from typing import Annotated, List, Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from database import get_db
from models.user import User
from utils.security import decode_token

REQUIRE_AUTH = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Annotated[Optional[HTTPAuthorizationCredentials], Depends(REQUIRE_AUTH)],
    db: Session = Depends(get_db),
) -> Optional[User]:
    """Return the authenticated user, or None if no token provided."""
    if credentials is None:
        return None
    payload = decode_token(credentials.credentials)
    if payload is None:
        return None
    user_id = payload.get("sub")
    if not user_id:
        return None
    try:
        uid = int(user_id)
    except (TypeError, ValueError):
        return None
    user = db.query(User).filter(User.id == uid).first()
    if not user or not user.is_active:
        return None
    if payload.get("role") and payload["role"] != user.role:
        # Never let an old session inherit newly granted privileges.
        return None
    return user


def require_user(current_user: Optional[User] = Depends(get_current_user)) -> User:
    """Require an authenticated user (any role)."""
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return current_user


def require_role(*allowed_roles: str):
    """Dependency factory: require authenticated user with one of the allowed roles."""

    def checker(current_user: User = Depends(require_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Requires one of roles: {', '.join(allowed_roles)}",
            )
        return current_user

    return checker


# Convenience aliases
require_citizen = require_role("citizen", "responder", "admin")
require_responder = require_role("responder", "admin")
require_admin = require_role("admin")


def require_approved_responder(
    current_user: User = Depends(require_user),
) -> User:
    """Require an authenticated responder who has been admin-approved.

    Admins are always considered approved. Pending (unapproved) responders
    are rejected with 403.
    """
    if current_user.role not in ("responder", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires responder or admin role",
        )
    if current_user.role == "responder" and not current_user.is_approved:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Responder account pending admin approval",
        )
    return current_user
