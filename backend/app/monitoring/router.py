from fastapi import APIRouter, Depends, Query, HTTPException
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from typing import Optional
from datetime import datetime, timedelta, timezone
import uuid

from app.database import get_db
from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.printers.models import Printer
from .models import PrinterStatus, TonerReading, TonerPrediction, PrinterEvent
from .schemas import (
    PrinterStatusResponse, TonerReadingResponse,
    TonerPredictionResponse, PrinterEventResponse, DashboardPrinterResponse
)

router = APIRouter(prefix="/monitoring", tags=["monitoring"])

@router.get("/dashboard", response_model=list[DashboardPrinterResponse])
async def dashboard(db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    printers = (await db.execute(select(Printer).where(Printer.is_active == True))).scalars().all()
    result = []
    for p in printers:
        status_row = (await db.execute(select(PrinterStatus).where(PrinterStatus.printer_id == p.id))).scalar_one_or_none()
        toner_rows = (await db.execute(
            select(TonerReading)
            .where(TonerReading.printer_id == p.id)
            .order_by(desc(TonerReading.recorded_at))
            .limit(20)
        )).scalars().all()
        pred_rows = (await db.execute(select(TonerPrediction).where(TonerPrediction.printer_id == p.id))).scalars().all()

        toner: dict = {}
        seen = set()
        for t in toner_rows:
            if t.cartridge not in seen:
                toner[t.cartridge] = t.level_pct
                seen.add(t.cartridge)

        preds: dict = {}
        for pr in pred_rows:
            preds[pr.cartridge] = {
                "days_remaining": pr.days_remaining,
                "depletion_date": pr.depletion_date.isoformat() if pr.depletion_date else None,
                "daily_usage_pct": pr.daily_usage_pct,
            }

        result.append(DashboardPrinterResponse(
            id=p.id,
            name=p.name,
            ip_address=p.ip_address,
            brand=p.brand,
            model=p.model,
            status=status_row.status if status_row else "unknown",
            status_msg=status_row.status_msg if status_row else None,
            last_seen=p.last_seen,
            toner=toner,
            predictions=preds,
        ))
    return result

@router.get("/printers/{printer_id}/toner", response_model=list[TonerReadingResponse])
async def toner_history(
    printer_id: uuid.UUID,
    hours: int = Query(default=168, ge=1, le=8760),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user)
):
    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    result = await db.execute(
        select(TonerReading)
        .where(TonerReading.printer_id == printer_id, TonerReading.recorded_at >= since)
        .order_by(TonerReading.recorded_at.asc())
    )
    return result.scalars().all()

@router.get("/printers/{printer_id}/predictions", response_model=list[TonerPredictionResponse])
async def toner_predictions(printer_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(TonerPrediction).where(TonerPrediction.printer_id == printer_id))
    return result.scalars().all()

@router.get("/events", response_model=list[PrinterEventResponse])
async def list_events(
    printer_id: Optional[uuid.UUID] = None,
    severity: Optional[str] = None,
    unresolved_only: bool = False,
    limit: int = Query(default=100, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user)
):
    q = select(PrinterEvent).order_by(desc(PrinterEvent.occurred_at)).limit(limit)
    if printer_id:
        q = q.where(PrinterEvent.printer_id == printer_id)
    if severity:
        q = q.where(PrinterEvent.severity == severity)
    if unresolved_only:
        q = q.where(PrinterEvent.resolved_at == None)
    result = await db.execute(q)
    return result.scalars().all()

@router.get("/report/pdf")
async def download_status_report(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    from .pdf_report import generate_status_pdf

    printers = (await db.execute(select(Printer).where(Printer.is_active == True))).scalars().all()
    data = []
    for p in printers:
        status_row = (await db.execute(
            select(PrinterStatus).where(PrinterStatus.printer_id == p.id)
        )).scalar_one_or_none()

        toner_rows = (await db.execute(
            select(TonerReading)
            .where(TonerReading.printer_id == p.id)
            .order_by(desc(TonerReading.recorded_at))
            .limit(20)
        )).scalars().all()
        toner: dict = {}
        seen: set = set()
        for t in toner_rows:
            if t.cartridge not in seen:
                toner[t.cartridge] = t.level_pct
                seen.add(t.cartridge)

        data.append({
            'name':       p.name,
            'ip_address': p.ip_address,
            'brand':      p.brand,
            'model':      p.model,
            'status':     status_row.status if status_row else 'unknown',
            'toner':      toner,
            'last_seen':  p.last_seen,
        })

    pdf_bytes = generate_status_pdf(data)
    filename  = f"printpulse_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M')}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/events/{event_id}/resolve")
async def resolve_event(
    event_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user)
):
    result = await db.execute(select(PrinterEvent).where(PrinterEvent.id == event_id))
    ev = result.scalar_one_or_none()
    if not ev:
        raise HTTPException(404, "Event not found")
    ev.resolved_at = datetime.now(timezone.utc)
    await db.commit()
    return {"id": ev.id, "resolved_at": ev.resolved_at.isoformat()}
