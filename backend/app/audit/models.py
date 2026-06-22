from sqlalchemy import Column, String, BigInteger, DateTime
from sqlalchemy.sql import func
from app.database import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id            = Column(BigInteger, primary_key=True, autoincrement=True)
    user_email    = Column(String(255), nullable=True)
    action        = Column(String(100), nullable=False)
    resource_type = Column(String(50), nullable=True)
    resource_name = Column(String(255), nullable=True)
    details       = Column(String(500), nullable=True)
    created_at    = Column(DateTime(timezone=True), server_default=func.now(), index=True)
