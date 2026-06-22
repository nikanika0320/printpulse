import aiosmtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime, timezone
from .base import BaseNotifier, AlertPayload
from .email_templates import alert_email_html
import structlog

log = structlog.get_logger()


class EmailNotifier(BaseNotifier):
    def __init__(self, config: dict):
        self.host      = config.get("host", "")
        self.port      = int(config.get("port", 587))
        self.username  = config.get("username", "")
        self.password  = config.get("password", "")
        self.from_addr = config.get("from", self.username)
        self.to_addr   = config.get("to", "")

    async def send(self, payload: AlertPayload) -> bool:
        if not self.host or not self.to_addr:
            return False

        date_str = datetime.now(timezone.utc).strftime('%B %d, %Y  ·  %H:%M UTC')
        subject  = f"[PrintPulse] {payload.severity.upper()}: {payload.printer_name}"
        html     = alert_email_html(
            printer_name=payload.printer_name,
            printer_ip=payload.printer_ip,
            event_type=payload.event_type,
            message=payload.message,
            severity=payload.severity,
            date_str=date_str,
        )
        plain = (
            f"PrintPulse Alert\n\n"
            f"Printer: {payload.printer_name} ({payload.printer_ip})\n"
            f"Event:   {payload.event_type}\n"
            f"Message: {payload.message}\n"
            f"Severity:{payload.severity}"
        )

        msg = MIMEMultipart("alternative")
        msg["From"]    = self.from_addr
        msg["To"]      = self.to_addr
        msg["Subject"] = subject
        msg.attach(MIMEText(plain, "plain"))
        msg.attach(MIMEText(html, "html"))

        try:
            await aiosmtplib.send(
                msg,
                hostname=self.host,
                port=self.port,
                username=self.username,
                password=self.password,
                start_tls=True,
            )
            return True
        except Exception as e:
            log.error("email_failed", error=str(e))
            return False
