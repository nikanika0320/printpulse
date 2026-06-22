from pydantic import BaseModel
from typing import Optional
import uuid
from datetime import datetime


class PrinterGroupCreate(BaseModel):
    name: str
    location: Optional[str] = None
    department: Optional[str] = None


class PrinterGroupResponse(BaseModel):
    id: uuid.UUID
    name: str
    location: Optional[str]
    department: Optional[str]
    model_config = {"from_attributes": True}


class PrinterCreate(BaseModel):
    name: str
    ip_address: str
    brand: str
    model: Optional[str] = None
    group_id: Optional[uuid.UUID] = None
    snmp_version: int = 2
    snmp_community: str = "public"
    snmp_v3_username: Optional[str] = None
    snmp_v3_auth_protocol: Optional[str] = None
    snmp_v3_auth_password: Optional[str] = None
    snmp_v3_priv_protocol: Optional[str] = None
    snmp_v3_priv_password: Optional[str] = None
    snmp_v3_context_name: Optional[str] = None
    poll_interval: int = 60
    notes: Optional[str] = None
    alert_threshold: Optional[int] = None


class PrinterUpdate(BaseModel):
    name: Optional[str] = None
    brand: Optional[str] = None
    model: Optional[str] = None
    group_id: Optional[uuid.UUID] = None
    snmp_version: Optional[int] = None
    snmp_community: Optional[str] = None
    snmp_v3_username: Optional[str] = None
    snmp_v3_auth_protocol: Optional[str] = None
    snmp_v3_auth_password: Optional[str] = None
    snmp_v3_priv_protocol: Optional[str] = None
    snmp_v3_priv_password: Optional[str] = None
    snmp_v3_context_name: Optional[str] = None
    poll_interval: Optional[int] = None
    is_active: Optional[bool] = None
    notes: Optional[str] = None
    alert_threshold: Optional[int] = None


class PrinterResponse(BaseModel):
    id: uuid.UUID
    name: str
    ip_address: str
    brand: str
    model: Optional[str]
    group_id: Optional[uuid.UUID]
    snmp_version: int
    snmp_community: str
    snmp_v3_username: Optional[str]
    snmp_v3_auth_protocol: Optional[str]
    snmp_v3_priv_protocol: Optional[str]
    snmp_v3_context_name: Optional[str]
    poll_interval: int
    is_active: bool
    notes: Optional[str] = None
    alert_threshold: Optional[int] = None
    page_count: int = 0
    page_count_updated_at: Optional[datetime] = None
    created_at: datetime
    last_seen: Optional[datetime]
    model_config = {"from_attributes": True}


class TonerReplacementCreate(BaseModel):
    cartridge: str
    notes: Optional[str] = None


class TonerReplacementResponse(BaseModel):
    id: int
    printer_id: uuid.UUID
    cartridge: str
    replaced_by: Optional[str]
    replaced_at: datetime
    notes: Optional[str]
    model_config = {"from_attributes": True}
