from datetime import datetime, timezone, timedelta
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.alerts.models import AlertRule, AlertLog, NotificationChannel
from app.notifications.base import AlertPayload
from app.notifications.dispatcher import dispatch
import structlog

log = structlog.get_logger()

async def evaluate_alerts(db: AsyncSession, printer_id, status: str, toner_readings: list, errors: list):
    rules = (await db.execute(
        select(AlertRule).where(AlertRule.is_active == True)
    )).scalars().all()

    channels_rows = (await db.execute(
        select(NotificationChannel).where(NotificationChannel.is_active == True)
    )).scalars().all()
    channels = [{"type": c.channel, "config": c.config} for c in channels_rows]

    if not channels:
        return

    from app.printers.models import Printer
    printer = (await db.execute(select(Printer).where(Printer.id == printer_id))).scalar_one_or_none()
    if not printer:
        return

    for rule in rules:
        if rule.applies_to == "printer" and str(rule.printer_id) != str(printer_id):
            continue

        triggered = False
        message = ""

        if rule.rule_type == "offline" and status == "offline":
            triggered = True
            message = f"Printer {printer.name} is offline"
        elif rule.rule_type == "toner_below" and rule.threshold is not None:
            for t in toner_readings:
                if t.level_pct <= rule.threshold:
                    triggered = True
                    message = f"{t.cartridge.capitalize()} toner at {t.level_pct}% (threshold: {rule.threshold}%)"
                    break
        elif rule.rule_type == "error" and errors:
            triggered = True
            message = f"Printer error: {', '.join(errors)}"

        if not triggered:
            continue

        # Throttle check
        since = datetime.now(timezone.utc) - timedelta(minutes=rule.throttle_mins)
        recent = (await db.execute(
            select(AlertLog).where(
                AlertLog.rule_id == rule.id,
                AlertLog.printer_id == printer_id,
                AlertLog.sent_at >= since
            )
        )).scalar_one_or_none()

        if recent:
            continue

        payload = AlertPayload(
            printer_name=printer.name,
            printer_ip=printer.ip_address,
            event_type=rule.rule_type,
            message=message,
            severity="critical" if rule.rule_type in ("offline", "error") else "warning",
        )
        await dispatch(payload, channels)

        log_entry = AlertLog(rule_id=rule.id, printer_id=printer_id, channel="all")
        db.add(log_entry)
        await db.commit()
