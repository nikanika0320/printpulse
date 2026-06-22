from datetime import datetime, timezone, timedelta
from typing import Optional
import numpy as np
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from app.monitoring.models import TonerReading, TonerPrediction
import structlog

log = structlog.get_logger()

async def compute_toner_predictions(db: AsyncSession, printer_id: str):
    since = datetime.now(timezone.utc) - timedelta(days=7)
    result = await db.execute(
        select(TonerReading)
        .where(TonerReading.printer_id == printer_id, TonerReading.recorded_at >= since)
        .order_by(TonerReading.recorded_at.asc())
    )
    readings = result.scalars().all()
    by_cartridge: dict = {}
    for r in readings:
        by_cartridge.setdefault(r.cartridge, []).append(r)

    for cartridge, records in by_cartridge.items():
        if len(records) < 3:
            continue
        t0 = records[0].recorded_at.timestamp()
        X = np.array([(r.recorded_at.timestamp() - t0) / 3600.0 for r in records])
        Y = np.array([float(r.level_pct) for r in records])
        if len(set(Y)) < 2:
            continue
        coeffs = np.polyfit(X, Y, 1)
        slope_per_hour = float(coeffs[0])
        if slope_per_hour >= 0:
            continue
        daily_usage = abs(slope_per_hour) * 24
        current_level = float(Y[-1])
        days_remaining: Optional[float] = current_level / daily_usage if daily_usage > 0 else None
        depletion_date = (datetime.now(timezone.utc) + timedelta(days=days_remaining)).date() if days_remaining else None

        await db.execute(delete(TonerPrediction).where(
            TonerPrediction.printer_id == printer_id,
            TonerPrediction.cartridge == cartridge
        ))
        pred = TonerPrediction(
            printer_id=printer_id,
            cartridge=cartridge,
            daily_usage_pct=round(daily_usage, 3),
            days_remaining=round(days_remaining, 1) if days_remaining else None,
            depletion_date=depletion_date,
        )
        db.add(pred)
    await db.commit()
    log.info("predictions_computed", printer_id=printer_id)
