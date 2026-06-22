from .email_notifier import EmailNotifier
from .telegram_notifier import TelegramNotifier
from .slack_notifier import SlackNotifier
from .webhook_notifier import WebhookNotifier
from .base import AlertPayload
import structlog

log = structlog.get_logger()
NOTIFIER_MAP = {"email": EmailNotifier, "telegram": TelegramNotifier, "slack": SlackNotifier, "webhook": WebhookNotifier}

async def dispatch(payload: AlertPayload, channels: list):
    for ch in channels:
        cls = NOTIFIER_MAP.get(ch.get("type", ""))
        if not cls:
            continue
        notifier = cls(ch.get("config", {}))
        try:
            success = await notifier.send(payload)
            log.info("notification", channel=ch["type"], success=success, printer=payload.printer_name)
        except Exception as e:
            log.error("notification_failed", channel=ch["type"], error=str(e))
