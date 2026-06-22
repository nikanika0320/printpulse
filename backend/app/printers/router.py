import csv
import io
import uuid
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.database import get_db
from app.auth.dependencies import get_current_user, require_admin
from app.auth.models import User
from .models import Printer, PrinterGroup
from .schemas import (PrinterCreate, PrinterUpdate, PrinterResponse, PrinterGroupCreate, PrinterGroupResponse,
                       TonerReplacementCreate, TonerReplacementResponse)

router = APIRouter(prefix="/printers", tags=["printers"])

@router.get("/groups", response_model=list[PrinterGroupResponse])
async def list_groups(db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(PrinterGroup))
    return result.scalars().all()

@router.post("/groups", response_model=PrinterGroupResponse)
async def create_group(data: PrinterGroupCreate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    group = PrinterGroup(**data.model_dump())
    db.add(group)
    await db.commit()
    await db.refresh(group)
    return group

@router.get("/", response_model=list[PrinterResponse])
async def list_printers(db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Printer).where(Printer.is_active == True))
    return result.scalars().all()

@router.get("/{printer_id}", response_model=PrinterResponse)
async def get_printer(printer_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Printer).where(Printer.id == printer_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Printer not found")
    return p

@router.post("/", response_model=PrinterResponse)
async def create_printer(data: PrinterCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_admin)):
    existing = await db.execute(select(Printer).where(Printer.ip_address == data.ip_address))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "IP address already exists")
    printer = Printer(**data.model_dump())
    db.add(printer)
    from app.audit.models import AuditLog
    db.add(AuditLog(user_email=user.email, action="create_printer", resource_type="printer", resource_name=data.name, details=f"IP: {data.ip_address}"))
    await db.commit()
    await db.refresh(printer)
    return printer

@router.patch("/{printer_id}", response_model=PrinterResponse)
async def update_printer(printer_id: uuid.UUID, data: PrinterUpdate, db: AsyncSession = Depends(get_db), user: User = Depends(require_admin)):
    result = await db.execute(select(Printer).where(Printer.id == printer_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Printer not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(p, k, v)
    from app.audit.models import AuditLog
    db.add(AuditLog(user_email=user.email, action="update_printer", resource_type="printer", resource_name=p.name))
    await db.commit()
    await db.refresh(p)
    return p

@router.delete("/{printer_id}")
async def delete_printer(printer_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(require_admin)):
    result = await db.execute(select(Printer).where(Printer.id == printer_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Printer not found")
    from app.audit.models import AuditLog
    db.add(AuditLog(user_email=user.email, action="delete_printer", resource_type="printer", resource_name=p.name))
    p.is_active = False
    await db.commit()
    return {"status": "deleted"}

@router.post("/{printer_id}/ping")
async def ping_printer(printer_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Printer).where(Printer.id == printer_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Printer not found")
    import asyncio, time
    reachable = False
    latency_ms = None
    responded_port = None
    PORT_NAMES = {9100: "JetDirect (9100)", 80: "HTTP (80)", 443: "HTTPS (443)"}
    tried_ports = []
    for port in [9100, 80, 443]:
        tried_ports.append(port)
        try:
            t0 = time.monotonic()
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection(p.ip_address, port), timeout=3.0
            )
            latency_ms = round((time.monotonic() - t0) * 1000)
            writer.close()
            try:
                await writer.wait_closed()
            except Exception:
                pass
            reachable = True
            responded_port = port
            break
        except Exception:
            continue
    return {
        "reachable": reachable,
        "latency_ms": latency_ms,
        "ip": p.ip_address,
        "port": responded_port,
        "port_name": PORT_NAMES.get(responded_port, "") if responded_port else None,
        "tried_ports": tried_ports,
    }

@router.post("/{printer_id}/snmp-check")
async def snmp_check_printer(printer_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Printer).where(Printer.id == printer_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Printer not found")
    from app.snmp.poller import get_driver
    driver = get_driver(
        brand=p.brand,
        ip=p.ip_address,
        community=p.snmp_community,
        snmp_version=p.snmp_version,
        v3_username=p.snmp_v3_username or "",
        v3_auth_protocol=p.snmp_v3_auth_protocol or "",
        v3_auth_password=p.snmp_v3_auth_password or "",
        v3_priv_protocol=p.snmp_v3_priv_protocol or "",
        v3_priv_password=p.snmp_v3_priv_password or "",
        v3_context_name=p.snmp_v3_context_name or "",
    )
    status = await driver.get_status()
    snmp_desc = f"v{p.snmp_version}c · {p.snmp_community}" if p.snmp_version != 3 else f"v3 · {p.snmp_v3_username or '—'}"
    return {
        "working": status != "offline",
        "status": status,
        "ip": p.ip_address,
        "snmp_version": p.snmp_version,
        "snmp_desc": snmp_desc,
        "community": p.snmp_community if p.snmp_version != 3 else None,
        "v3_username": p.snmp_v3_username if p.snmp_version == 3 else None,
    }

@router.post("/{printer_id}/force-poll")
async def force_poll_printer(printer_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(Printer).where(Printer.id == printer_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Printer not found")
    from app.snmp.poller import get_driver
    from app.monitoring.models import PrinterStatus
    from datetime import datetime, timezone
    driver = get_driver(
        brand=p.brand, ip=p.ip_address, community=p.snmp_community,
        snmp_version=p.snmp_version, v3_username=p.snmp_v3_username or "",
        v3_auth_protocol=p.snmp_v3_auth_protocol or "", v3_auth_password=p.snmp_v3_auth_password or "",
        v3_priv_protocol=p.snmp_v3_priv_protocol or "", v3_priv_password=p.snmp_v3_priv_password or "",
        v3_context_name=p.snmp_v3_context_name or "",
    )
    try:
        status = await driver.get_status()
        now = datetime.now(timezone.utc)
        status_row = (await db.execute(select(PrinterStatus).where(PrinterStatus.printer_id == p.id))).scalar_one_or_none()
        if status_row:
            status_row.status = status
            status_row.updated_at = now
        else:
            db.add(PrinterStatus(printer_id=p.id, status=status, updated_at=now))
        p.last_seen = now
        await db.commit()
        return {"status": status, "polled_at": now.isoformat(), "success": True}
    except Exception as e:
        return {"status": "error", "error": str(e), "success": False}

class NetworkScanRequest(BaseModel):
    subnet: str
    start: int = 1
    end: int = 50

@router.post("/scan-network")
async def scan_network(body: NetworkScanRequest, _: User = Depends(get_current_user)):
    import asyncio, time
    subnet = body.subnet.strip().rstrip(".")
    start = max(1, min(254, body.start))
    end = max(start, min(254, body.end))
    if (end - start + 1) > 100:
        raise HTTPException(400, "Maximum scan range is 100 IPs")

    results = []
    sem = asyncio.Semaphore(25)

    async def probe(ip: str):
        async with sem:
            for port in [9100, 80, 443]:
                try:
                    t0 = time.monotonic()
                    _, writer = await asyncio.wait_for(
                        asyncio.open_connection(ip, port), timeout=1.5
                    )
                    latency = round((time.monotonic() - t0) * 1000)
                    writer.close()
                    try:
                        await writer.wait_closed()
                    except Exception:
                        pass
                    results.append({"ip": ip, "reachable": True, "port": port, "latency_ms": latency})
                    return
                except Exception:
                    continue

    await asyncio.gather(*[probe(f"{subnet}.{i}") for i in range(start, end + 1)], return_exceptions=True)
    return sorted(results, key=lambda x: int(x["ip"].split(".")[-1]))

@router.get("/{printer_id}/replacements", response_model=list[TonerReplacementResponse])
async def get_toner_replacements(printer_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    from app.monitoring.models import TonerReplacement
    from sqlalchemy import desc
    result = await db.execute(
        select(TonerReplacement)
        .where(TonerReplacement.printer_id == printer_id)
        .order_by(desc(TonerReplacement.replaced_at))
        .limit(50)
    )
    return result.scalars().all()

@router.post("/{printer_id}/replacements", response_model=TonerReplacementResponse)
async def add_toner_replacement(printer_id: uuid.UUID, data: TonerReplacementCreate, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    from app.monitoring.models import TonerReplacement
    from app.audit.models import AuditLog
    replacement = TonerReplacement(
        printer_id=printer_id,
        cartridge=data.cartridge,
        replaced_by=user.email,
        notes=data.notes,
    )
    db.add(replacement)
    result = await db.execute(select(Printer).where(Printer.id == printer_id))
    p = result.scalar_one_or_none()
    db.add(AuditLog(user_email=user.email, action="replace_toner", resource_type="printer",
                    resource_name=p.name if p else str(printer_id), details=f"Cartridge: {data.cartridge}"))
    await db.commit()
    await db.refresh(replacement)
    return replacement

@router.post("/import/csv")
async def import_csv(file: UploadFile = File(...), db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    content = await file.read()
    reader = csv.DictReader(io.StringIO(content.decode()))
    created = 0
    errors = []
    for i, row in enumerate(reader):
        try:
            group_id = None
            loc = row.get("location", "").strip()
            dept = row.get("department", "").strip()
            if loc or dept:
                group = PrinterGroup(name=loc or dept, location=loc or None, department=dept or None)
                db.add(group)
                await db.flush()
                group_id = group.id
            printer = Printer(
                name=row["name"].strip(),
                ip_address=row["ip_address"].strip(),
                brand=row["brand"].strip().lower(),
                model=row.get("model", "").strip() or None,
                group_id=group_id,
                snmp_community=row.get("snmp_community", "public").strip() or "public",
            )
            db.add(printer)
            created += 1
        except Exception as e:
            errors.append(f"Row {i+2}: {str(e)}")
    await db.commit()
    return {"created": created, "errors": errors}
