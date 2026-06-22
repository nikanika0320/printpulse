import asyncio
from workers.celery_app import celery_app
from app.database import AsyncSessionLocal
from app.printers.models import Printer
from app.analytics.toner import compute_toner_predictions
from sqlalchemy import select
import structlog

log = structlog.get_logger()

@celery_app.task(name="workers.tasks.run_analytics.compute_all_predictions")
def compute_all_predictions():
    asyncio.run(_compute_async())

async def _compute_async():
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Printer).where(Printer.is_active == True))
        printers = result.scalars().all()
        for p in printers:
            try:
                await compute_toner_predictions(db, str(p.id))
            except Exception as e:
                log.error("analytics_failed", printer_id=str(p.id), error=str(e))
    log.info("analytics_complete", total=len(printers))
