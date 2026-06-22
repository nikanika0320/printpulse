import httpx
from .base import BaseNotifier, AlertPayload

class SlackNotifier(BaseNotifier):
    def __init__(self, config: dict):
        self.webhook_url = config.get("webhook_url", "")

    async def send(self, payload: AlertPayload) -> bool:
        if not self.webhook_url:
            return False
        color = {"info": "#36a64f", "warning": "#ff9800", "critical": "#e74c3c"}.get(payload.severity, "#36a64f")
        body = {"attachments": [{"color": color, "title": f"PrintWatch: {payload.printer_name}",
                "text": payload.message, "fields": [
                    {"title": "Event", "value": payload.event_type, "short": True},
                    {"title": "Severity", "value": payload.severity, "short": True},
                    {"title": "IP", "value": payload.printer_ip, "short": True}]}]}
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(self.webhook_url, json=body)
            return resp.status_code == 200
