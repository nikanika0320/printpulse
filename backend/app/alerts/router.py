import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.database import get_db
from app.auth.dependencies import get_current_user, require_admin
from app.auth.models import User
from app.printers.models import Printer
from .models import AlertRule, AlertLog, NotificationChannel
from .schemas import AlertRuleCreate, AlertRuleResponse, ChannelConfig, ChannelResponse

router = APIRouter(prefix="/alerts", tags=["alerts"])

@router.get("/rules", response_model=list[AlertRuleResponse])
async def list_rules(db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(AlertRule))
    return result.scalars().all()

@router.post("/rules", response_model=AlertRuleResponse)
async def create_rule(data: AlertRuleCreate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    rule = AlertRule(**data.model_dump())
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return rule

@router.patch("/rules/{rule_id}")
async def toggle_rule(rule_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(AlertRule).where(AlertRule.id == rule_id))
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(404, "Rule not found")
    rule.is_active = not rule.is_active
    await db.commit()
    return {"id": str(rule.id), "is_active": rule.is_active}

@router.delete("/rules/{rule_id}")
async def delete_rule(rule_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(AlertRule).where(AlertRule.id == rule_id))
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(404, "Rule not found")
    await db.delete(rule)
    await db.commit()
    return {"status": "deleted"}

@router.get("/channels", response_model=list[ChannelResponse])
async def list_channels(db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(NotificationChannel))
    return result.scalars().all()

@router.put("/channels/{channel_type}")
async def upsert_channel(channel_type: str, data: ChannelConfig, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(NotificationChannel).where(NotificationChannel.channel == channel_type))
    ch = result.scalar_one_or_none()
    if ch:
        ch.config = data.config
        ch.is_active = data.is_active
    else:
        ch = NotificationChannel(channel=channel_type, config=data.config, is_active=data.is_active)
        db.add(ch)
    await db.commit()
    await db.refresh(ch)
    return ch

@router.post("/channels/{channel_type}/test")
async def test_channel(channel_type: str, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(NotificationChannel).where(NotificationChannel.channel == channel_type))
    ch = result.scalar_one_or_none()
    if not ch or not ch.is_active:
        raise HTTPException(404, "Channel not configured or inactive")
    from app.notifications.base import AlertPayload
    from app.notifications.dispatcher import dispatch
    payload = AlertPayload(
        printer_name="Test Printer",
        printer_ip="10.0.0.1",
        event_type="test",
        message="This is a test notification from PrintPulse. Your alert channel is working correctly.",
        severity="info"
    )
    await dispatch(payload, [{"type": channel_type, "config": ch.config}])
    return {"status": "sent", "channel": channel_type}

@router.get("/logs")
async def list_alert_logs(
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user)
):
    result = await db.execute(
        select(AlertLog).order_by(desc(AlertLog.sent_at)).limit(limit)
    )
    logs = result.scalars().all()

    # Enrich with rule names and printer names
    enriched = []
    for log in logs:
        rule_name = None
        printer_name = None
        if log.rule_id:
            r = (await db.execute(select(AlertRule).where(AlertRule.id == log.rule_id))).scalar_one_or_none()
            rule_name = r.name if r else None
        if log.printer_id:
            p = (await db.execute(select(Printer).where(Printer.id == log.printer_id))).scalar_one_or_none()
            printer_name = p.name if p else None
        enriched.append({
            "id": log.id,
            "rule_id": str(log.rule_id) if log.rule_id else None,
            "rule_name": rule_name,
            "printer_id": str(log.printer_id) if log.printer_id else None,
            "printer_name": printer_name,
            "channel": log.channel,
            "sent_at": log.sent_at.isoformat(),
        })
    return enriched
