import uuid
from sqlalchemy import Column, String, Boolean, DateTime, Integer, SmallInteger, ForeignKey, BigInteger, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base

class PrinterGroup(Base):
    __tablename__ = "printer_groups"
    id         = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name       = Column(String(255), nullable=False)
    location   = Column(String(255))
    department = Column(String(255))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    printers   = relationship("Printer", back_populates="group")

class Printer(Base):
    __tablename__ = "printers"
    id             = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name           = Column(String(255), nullable=False)
    ip_address     = Column(String(50), unique=True, nullable=False)
    brand          = Column(String(50), nullable=False)
    model          = Column(String(255))
    group_id       = Column(UUID(as_uuid=True), ForeignKey("printer_groups.id"), nullable=True)
    snmp_community        = Column(String(100), default="public")
    snmp_version          = Column(SmallInteger, default=2)
    snmp_v3_username      = Column(String(255), nullable=True)
    snmp_v3_auth_protocol = Column(String(20), nullable=True)
    snmp_v3_auth_password = Column(String(255), nullable=True)
    snmp_v3_priv_protocol = Column(String(20), nullable=True)
    snmp_v3_priv_password = Column(String(255), nullable=True)
    snmp_v3_context_name  = Column(String(255), nullable=True)
    poll_interval         = Column(Integer, default=60)
    is_active      = Column(Boolean, default=True)
    notes          = Column(Text, nullable=True)
    alert_threshold = Column(Integer, nullable=True)
    page_count     = Column(BigInteger, default=0, server_default='0')
    page_count_updated_at = Column(DateTime(timezone=True), nullable=True)
    created_at     = Column(DateTime(timezone=True), server_default=func.now())
    last_seen      = Column(DateTime(timezone=True), nullable=True)
    group          = relationship("PrinterGroup", back_populates="printers")
    status         = relationship("PrinterStatus", back_populates="printer", uselist=False)
    toner_readings = relationship("TonerReading", back_populates="printer")
    predictions    = relationship("TonerPrediction", back_populates="printer")
    replacements   = relationship("TonerReplacement", back_populates="printer")
