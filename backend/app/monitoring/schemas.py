from pydantic import BaseModel
from typing import Optional, Any
from datetime import datetime, date
import uuid

class PrinterStatusResponse(BaseModel):
    printer_id: uuid.UUID
    status: str
    status_msg: Optional[str]
    updated_at: datetime
    model_config = {"from_attributes": True}

class TonerReadingResponse(BaseModel):
    id: int
    printer_id: uuid.UUID
    cartridge: str
    level_pct: int
    recorded_at: datetime
    model_config = {"from_attributes": True}

class TonerPredictionResponse(BaseModel):
    printer_id: uuid.UUID
    cartridge: str
    daily_usage_pct: Optional[float]
    days_remaining: Optional[float]
    depletion_date: Optional[date]
    computed_at: datetime
    model_config = {"from_attributes": True}

class PrinterEventResponse(BaseModel):
    id: int
    printer_id: uuid.UUID
    event_type: str
    severity: str
    message: Optional[str]
    occurred_at: datetime
    resolved_at: Optional[datetime]
    model_config = {"from_attributes": True}

class DashboardPrinterResponse(BaseModel):
    id: uuid.UUID
    name: str
    ip_address: str
    brand: str
    model: Optional[str]
    status: str
    status_msg: Optional[str]
    last_seen: Optional[datetime]
    toner: dict[str, Any]
    predictions: dict[str, Any]
