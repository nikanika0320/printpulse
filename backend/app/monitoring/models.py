import uuid
from sqlalchemy import Column, String, SmallInteger, Float, BigInteger, ForeignKey, DateTime, Date
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base

class PrinterStatus(Base):
    __tablename__ = "printer_status"
    printer_id = Column(UUID(as_uuid=True), ForeignKey("printers.id", ondelete="CASCADE"), primary_key=True)
    status     = Column(String(50), nullable=False)
    status_msg = Column(String(500), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    printer    = relationship("Printer", back_populates="status")

class TonerReading(Base):
    __tablename__ = "toner_readings"
    id          = Column(BigInteger, primary_key=True, autoincrement=True)
    printer_id  = Column(UUID(as_uuid=True), ForeignKey("printers.id", ondelete="CASCADE"), nullable=False, index=True)
    cartridge   = Column(String(50), nullable=False)
    level_pct   = Column(SmallInteger, nullable=False)
    recorded_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    printer     = relationship("Printer", back_populates="toner_readings")

class TonerPrediction(Base):
    __tablename__ = "toner_predictions"
    printer_id      = Column(UUID(as_uuid=True), ForeignKey("printers.id", ondelete="CASCADE"), primary_key=True)
    cartridge       = Column(String(50), primary_key=True)
    daily_usage_pct = Column(Float, nullable=True)
    days_remaining  = Column(Float, nullable=True)
    depletion_date  = Column(Date, nullable=True)
    computed_at     = Column(DateTime(timezone=True), server_default=func.now())
    printer         = relationship("Printer", back_populates="predictions")

class PrinterEvent(Base):
    __tablename__ = "printer_events"
    id          = Column(BigInteger, primary_key=True, autoincrement=True)
    printer_id  = Column(UUID(as_uuid=True), ForeignKey("printers.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type  = Column(String(100), nullable=False)
    severity    = Column(String(20), nullable=False)
    message     = Column(String(1000), nullable=True)
    occurred_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

class TonerReplacement(Base):
    __tablename__ = "toner_replacements"
    id          = Column(BigInteger, primary_key=True, autoincrement=True)
    printer_id  = Column(UUID(as_uuid=True), ForeignKey("printers.id", ondelete="CASCADE"), nullable=False, index=True)
    cartridge   = Column(String(50), nullable=False)
    replaced_by = Column(String(255), nullable=True)
    replaced_at = Column(DateTime(timezone=True), server_default=func.now())
    notes       = Column(String(500), nullable=True)
    printer     = relationship("Printer", back_populates="replacements")
