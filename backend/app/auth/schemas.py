from pydantic import BaseModel, EmailStr
from typing import Optional
import uuid


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    user_id: str
    requires_2fa: bool = False
    must_setup_2fa: bool = False
    two_fa_token: Optional[str] = None
    setup_2fa_token: Optional[str] = None


class UserCreate(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None
    password: str
    role: str = "operator"


class UserResponse(BaseModel):
    id: uuid.UUID
    email: str
    full_name: Optional[str]
    role: str
    is_active: bool
    totp_enabled: bool = False

    model_config = {"from_attributes": True}


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: Optional[str] = None
    password: str


class TwoFAVerifyRequest(BaseModel):
    two_fa_token: str
    code: str


class TwoFASetupResponse(BaseModel):
    secret: str
    qr_uri: str


class TwoFAEnableRequest(BaseModel):
    code: str


class TwoFADisableRequest(BaseModel):
    code: str
