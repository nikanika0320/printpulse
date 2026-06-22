import httpx
from .base import BaseNotifier, AlertPayload
from dataclasses import asdict

class WebhookNotifier(BaseNotifier):
    def __init__(self, config: dict):
        self.url = config.get("url", "")
        self.headers = config.get("headers", {})

    async def send(self, payload: AlertPayload) -> bool:
        if not self.url:
            return False
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(self.url, json=asdict(payload), headers=self.headers)
            return resp.status_code < 300
