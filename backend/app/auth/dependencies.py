from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.database import get_db
from .models import User
from .service import decode_token

bearer = HTTPBearer()

# Role hierarchy — higher index = more permissions
ROLE_HIERARCHY = ["viewer", "operator", "technician", "admin", "super_admin"]


def role_level(role: str) -> int:
    try:
        return ROLE_HIERARCHY.index(role)
    except ValueError:
        return -1


async def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(bearer),
    db: AsyncSession = Depends(get_db)
) -> User:
    payload = decode_token(creds.credentials)
    if not payload or payload.get("type"):
        # Reject 2FA-pending / setup tokens — they are not full access tokens
        raise HTTPException(status_code=401, detail="Invalid or incomplete token")
    result = await db.execute(select(User).where(User.id == payload["sub"]))
    user = result.scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive")
    return user


def _require_role(minimum_role: str):
    def checker(user: User = Depends(get_current_user)) -> User:
        if role_level(user.role) < role_level(minimum_role):
            raise HTTPException(
                status_code=403,
                detail=f"Requires '{minimum_role}' role or higher. Your role: '{user.role}'"
            )
        return user
    return checker


# Convenience dependencies
require_viewer      = _require_role("viewer")       # any logged-in user
require_operator    = _require_role("operator")
require_technician  = _require_role("technician")
require_admin       = _require_role("admin")
require_super_admin = _require_role("super_admin")
