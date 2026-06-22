import httpx
from .base import BaseNotifier, AlertPayload

EMOJIS = {"info": "ℹ️", "warning": "⚠️", "critical": "🚨"}

class TelegramNotifier(BaseNotifier):
    def __init__(self, config: dict):
        self.bot_token = config.get("bot_token", "")
        self.chat_id = config.get("chat_id", "")

    async def send(self, payload: AlertPayload) -> bool:
        if not self.bot_token or not self.chat_id:
            return False
        emoji = EMOJIS.get(payload.severity, "ℹ️")
        text = (f"{emoji} *PrintWatch Alert*\n"
                f"Printer: `{payload.printer_name}` ({payload.printer_ip})\n"
                f"Event: `{payload.event_type}`\nMessage: {payload.message}")
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(
                f"https://api.telegram.org/bot{self.bot_token}/sendMessage",
                json={"chat_id": self.chat_id, "text": text, "parse_mode": "Markdown"}
            )
            return resp.status_code == 200
