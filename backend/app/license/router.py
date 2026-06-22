from fastapi import APIRouter, Depends
from app.auth.dependencies import get_current_user
from app.auth.models import User
from .validator import get_license

router = APIRouter(prefix="/license", tags=["license"])


@router.get("/status")
async def license_status(_: User = Depends(get_current_user)):
    return get_license().to_dict()
