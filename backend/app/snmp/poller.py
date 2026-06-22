from typing import Optional
from .base import SNMPDriver, PrinterSnapshot
from .hp import HPDriver
from .canon import CanonDriver
from .epson import EpsonDriver
import structlog

log = structlog.get_logger()
DRIVER_MAP = {"hp": HPDriver, "canon": CanonDriver, "epson": EpsonDriver}

def get_driver(brand: str, ip: str, community: str = "public",
               snmp_version: int = 2,
               v3_username: str = "",
               v3_auth_protocol: str = "",
               v3_auth_password: str = "",
               v3_priv_protocol: str = "",
               v3_priv_password: str = "",
               v3_context_name: str = "") -> SNMPDriver:
    cls = DRIVER_MAP.get(brand.lower(), HPDriver)
    return cls(
        ip=ip,
        community=community,
        snmp_version=snmp_version,
        v3_username=v3_username,
        v3_auth_protocol=v3_auth_protocol,
        v3_auth_password=v3_auth_password,
        v3_priv_protocol=v3_priv_protocol,
        v3_priv_password=v3_priv_password,
        v3_context_name=v3_context_name,
    )

async def poll_printer(printer_id: str, brand: str, ip: str,
                       community: str = "public",
                       snmp_version: int = 2,
                       v3_username: str = "",
                       v3_auth_protocol: str = "",
                       v3_auth_password: str = "",
                       v3_priv_protocol: str = "",
                       v3_priv_password: str = "",
                       v3_context_name: str = "") -> Optional[PrinterSnapshot]:
    driver = get_driver(
        brand, ip, community,
        snmp_version=snmp_version,
        v3_username=v3_username,
        v3_auth_protocol=v3_auth_protocol,
        v3_auth_password=v3_auth_password,
        v3_priv_protocol=v3_priv_protocol,
        v3_priv_password=v3_priv_password,
        v3_context_name=v3_context_name,
    )
    try:
        snapshot = await driver.poll()
        log.info("polled", printer_id=printer_id, ip=ip, status=snapshot.status,
                 snmp_version=snmp_version)
        return snapshot
    except Exception as e:
        log.error("poll_failed", printer_id=printer_id, ip=ip, error=str(e))
        return None
