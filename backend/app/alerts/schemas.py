from pydantic import BaseModel
from typing import Optional, Any
import uuid
from datetime import datetime

class AlertRuleCreate(BaseModel):
    name: str
    rule_type: str
    threshold: Optional[int] = None
    applies_to: str = "all"
    printer_id: Optional[uuid.UUID] = None
    channels: list = []
    throttle_mins: int = 60

class AlertRuleResponse(BaseModel):
    id: uuid.UUID
    name: str
    rule_type: str
    threshold: Optional[int]
    applies_to: str
    printer_id: Optional[uuid.UUID]
    channels: list
    throttle_mins: int
    is_active: bool
    created_at: datetime
    model_config = {"from_attributes": True}

class ChannelConfig(BaseModel):
    channel: str
    config: dict
    is_active: bool = True

class ChannelResponse(BaseModel):
    id: uuid.UUID
    channel: str
    config: dict
    is_active: bool
    model_config = {"from_attributes": True}
