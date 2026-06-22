import asyncio
from datetime import datetime, timezone
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from sqlalchemy.pool import NullPool
from workers.celery_app import celery_app
from app.config import get_settings
from app.printers.models import Printer
from app.monitoring.models import PrinterStatus, TonerReading, PrinterEvent
from app.snmp.poller import poll_printer
from app.alerts.service import evaluate_alerts
import structlog

log = structlog.get_logger()


def _make_session_factory():
    """Fresh engine per asyncio.run() call — NullPool avoids loop/connection mismatch."""
    settings = get_settings()
    eng = create_async_engine(settings.database_url, poolclass=NullPool)
    return async_sessionmaker(eng, expire_on_commit=False), eng


@celery_app.task(name="workers.tasks.poll_printers.poll_all")
def poll_all():
    asyncio.run(_poll_all_async())


async def _poll_all_async():
    Session, engine = _make_session_factory()
    try:
        async with Session() as db:
            result = await db.execute(select(Printer).where(Printer.is_active == True))
            printers = result.scalars().all()

        semaphore = asyncio.Semaphore(10)

        async def poll_one(printer):
            async with semaphore:
                snapshot = await poll_printer(
                    str(printer.id), printer.brand, str(printer.ip_address),
                    community=printer.snmp_community or "public",
                    snmp_version=printer.snmp_version or 2,
                    v3_username=printer.snmp_v3_username or "",
                    v3_auth_protocol=printer.snmp_v3_auth_protocol or "",
                    v3_auth_password=printer.snmp_v3_auth_password or "",
                    v3_priv_protocol=printer.snmp_v3_priv_protocol or "",
                    v3_priv_password=printer.snmp_v3_priv_password or "",
                    v3_context_name=printer.snmp_v3_context_name or "",
                )
                if snapshot is None:
                    snap_status = "offline"
                    toner = []
                    errors = []
                    page_count = None
                else:
                    snap_status = snapshot.status
                    toner = snapshot.toner_readings
                    errors = snapshot.error_codes
                    page_count = snapshot.page_count

                async with Session() as db:
                    existing = (
                        await db.execute(
                            select(PrinterStatus).where(PrinterStatus.printer_id == printer.id)
                        )
                    ).scalar_one_or_none()
                    now = datetime.now(timezone.utc)
                    old_status = None

                    if existing:
                        old_status = existing.status
                        existing.status = snap_status
                        existing.status_msg = ", ".join(errors) if errors else None
                        existing.updated_at = now
                    else:
                        ps = PrinterStatus(
                            printer_id=printer.id,
                            status=snap_status,
                            status_msg=", ".join(errors) if errors else None,
                        )
                        db.add(ps)

                    for t in toner:
                        reading = TonerReading(
                            printer_id=printer.id,
                            cartridge=t.cartridge,
                            level_pct=t.level_pct,
                        )
                        db.add(reading)

                    if old_status and old_status != snap_status:
                        sev = "critical" if snap_status in ("offline", "error") else "info"
                        event = PrinterEvent(
                            printer_id=printer.id,
                            event_type="status_change",
                            severity=sev,
                            message=f"Status changed: {old_status} -> {snap_status}",
                        )
                        db.add(event)

                    update_vals = {"last_seen": now}
                    if page_count is not None:
                        update_vals["page_count"] = page_count
                        update_vals["page_count_updated_at"] = now
                    await db.execute(
                        update(Printer).where(Printer.id == printer.id).values(**update_vals)
                    )
                    await db.commit()
                    await evaluate_alerts(db, printer.id, snap_status, toner, errors)

        await asyncio.gather(*[poll_one(p) for p in printers])
        log.info("poll_cycle_complete", total=len(printers))
    finally:
        await engine.dispose()
