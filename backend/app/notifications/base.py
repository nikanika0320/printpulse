from abc import ABC, abstractmethod
from dataclasses import dataclass

@dataclass
class AlertPayload:
    printer_name: str
    printer_ip: str
    event_type: str
    message: str
    severity: str

class BaseNotifier(ABC):
    @abstractmethod
    async def send(self, payload: AlertPayload) -> bool: ...
