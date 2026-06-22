import uuid
from sqlalchemy import Column, String, Boolean, DateTime, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
from app.database import Base

class User(Base):
    __tablename__ = "users"
    id                    = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email                 = Column(String(255), unique=True, nullable=False, index=True)
    full_name             = Column(String(255))
    hashed_pwd            = Column(String(255), nullable=False)
    role                  = Column(String(50), nullable=False, default="operator")
    is_active             = Column(Boolean, default=True)
    created_at            = Column(DateTime(timezone=True), server_default=func.now())
    # 2FA
    totp_secret           = Column(String(64), nullable=True)
    totp_enabled          = Column(Boolean, default=False, nullable=False)
    # Account lockout
    failed_login_attempts = Column(Integer, default=0, nullable=False)
    locked_until          = Column(DateTime(timezone=True), nullable=True)
