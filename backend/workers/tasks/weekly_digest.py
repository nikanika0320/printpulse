import asyncio
from datetime import datetime, timezone
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from sqlalchemy.pool import NullPool
from workers.celery_app import celery_app
from app.config import get_settings
import structlog

log = structlog.get_logger()


def _make_session_factory():
    settings = get_settings()
    eng = create_async_engine(settings.database_url, poolclass=NullPool)
    return async_sessionmaker(eng, expire_on_commit=False), eng


@celery_app.task(name="workers.tasks.weekly_digest.send_weekly_digest")
def send_weekly_digest():
    asyncio.run(_send_digest_async())


async def _send_digest_async():
    Session, engine = _make_session_factory()
    try:
        async with Session() as db:
            from app.alerts.models import NotificationChannel
            ch_row = (await db.execute(
                select(NotificationChannel).where(
                    NotificationChannel.channel == "email",
                    NotificationChannel.is_active == True,
                )
            )).scalar_one_or_none()

            if not ch_row:
                log.info("weekly_digest_skipped", reason="no email channel configured")
                return

            from app.printers.models import Printer
            from app.monitoring.models import PrinterStatus, TonerReading

            printers = (await db.execute(
                select(Printer).where(Printer.is_active == True)
            )).scalars().all()

            _ORDER = ['black', 'cyan', 'magenta', 'yellow']
            _ABBR  = {'black': 'K', 'cyan': 'C', 'magenta': 'M', 'yellow': 'Y'}

            rows = []
            for p in printers:
                status_row = (await db.execute(
                    select(PrinterStatus).where(PrinterStatus.printer_id == p.id)
                )).scalar_one_or_none()
                status = status_row.status if status_row else "unknown"

                toner_rows = (await db.execute(
                    select(TonerReading)
                    .where(TonerReading.printer_id == p.id)
                    .order_by(desc(TonerReading.recorded_at))
                    .limit(8)
                )).scalars().all()

                seen: set = set()
                toner: dict = {}
                for t in toner_rows:
                    if t.cartridge not in seen:
                        toner[t.cartridge] = t.level_pct
                        seen.add(t.cartridge)

                parts = [f"{_ABBR.get(k,k[0].upper())}:{v}%" for k in _ORDER if k in toner and v >= 0]
                extra = [f"{k[0].upper()}:{v}%" for k, v in toner.items() if k not in _ORDER and v >= 0]
                toner_str = '  '.join(parts + extra) or 'N/A'
                has_low   = any(0 <= v <= 20 for v in toner.values())

                rows.append({
                    'name':          p.name,
                    'ip':            p.ip_address,
                    'status':        status,
                    'toner_str':     toner_str,
                    'has_low_toner': has_low,
                })

            if not rows:
                return

            from app.notifications.email_templates import weekly_digest_html
            date_str = datetime.now(timezone.utc).strftime('%B %d, %Y')
            html     = weekly_digest_html(rows, date_str)
            plain    = "PrintPulse Weekly Report\n\n" + "\n".join(
                f"{r['name']} ({r['ip']}) — {r['status'].upper()} — {r['toner_str']}"
                for r in rows
            )

            cfg = ch_row.config
            import aiosmtplib
            from email.mime.text import MIMEText
            from email.mime.multipart import MIMEMultipart

            msg = MIMEMultipart("alternative")
            msg["From"]    = cfg.get("from", cfg.get("username", ""))
            msg["To"]      = cfg.get("to", "")
            msg["Subject"] = f"[PrintPulse] Weekly Toner Report — {date_str}"
            msg.attach(MIMEText(plain, "plain"))
            msg.attach(MIMEText(html, "html"))

            try:
                await aiosmtplib.send(
                    msg,
                    hostname=cfg.get("host", ""),
                    port=int(cfg.get("port", 587)),
                    username=cfg.get("username", ""),
                    password=cfg.get("password", ""),
                    start_tls=True,
                )
                log.info("weekly_digest_sent", printers=len(printers))
            except Exception as e:
                log.error("weekly_digest_failed", error=str(e))
    finally:
        await engine.dispose()
