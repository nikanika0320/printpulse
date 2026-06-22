from celery import Celery
from app.config import get_settings

settings = get_settings()

celery_app = Celery(
    "printwatch",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=[
        "workers.tasks.poll_printers",
        "workers.tasks.run_analytics",
        "workers.tasks.weekly_digest",
    ]
)

celery_app.conf.update(
    task_serializer="json",
    result_expires=3600,
    timezone="UTC",
    task_routes={
        "workers.tasks.poll_printers.*": {"queue": "monitoring"},
        "workers.tasks.run_analytics.*": {"queue": "monitoring"},
    },
    beat_schedule={
        "poll-all-printers": {
            "task": "workers.tasks.poll_printers.poll_all",
            "schedule": 60.0,
        },
        "run-toner-analytics": {
            "task": "workers.tasks.run_analytics.compute_all_predictions",
            "schedule": 3600.0,
        },
        "weekly-toner-digest": {
            "task": "workers.tasks.weekly_digest.send_weekly_digest",
            "schedule": 604800.0,  # every 7 days
        },
    }
)
