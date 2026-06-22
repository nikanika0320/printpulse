import uuid
from sqlalchemy import Column, String, Integer, Boolean, DateTime, BigInteger, ForeignKey
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.sql import func
from app.database import Base

class AlertRule(Base):
    __tablename__ = "alert_rules"
    id           = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name         = Column(String(255), nullable=False)
    rule_type    = Column(String(100), nullable=False)
    threshold    = Column(Integer, nullable=True)
    applies_to   = Column(String(50), default="all")
    printer_id   = Column(UUID(as_uuid=True), ForeignKey("printers.id"), nullable=True)
    channels     = Column(JSONB, default=list)
    throttle_mins = Column(Integer, default=60)
    is_active    = Column(Boolean, default=True)
    created_at   = Column(DateTime(timezone=True), server_default=func.now())

class AlertLog(Base):
    __tablename__ = "alert_log"
    id         = Column(BigInteger, primary_key=True, autoincrement=True)
    rule_id    = Column(UUID(as_uuid=True), ForeignKey("alert_rules.id"), nullable=True)
    printer_id = Column(UUID(as_uuid=True), ForeignKey("printers.id"), nullable=True)
    channel    = Column(String(50))
    sent_at    = Column(DateTime(timezone=True), server_default=func.now())

class NotificationChannel(Base):
    __tablename__ = "notification_channels"
    id         = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    channel    = Column(String(50), unique=True, nullable=False)
    config     = Column(JSONB, nullable=False, default=dict)
    is_active  = Column(Boolean, default=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
