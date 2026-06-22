from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Optional
import asyncio
import structlog

log = structlog.get_logger()

# Auth protocol name → pysnmp constant (loaded lazily)
_AUTH_PROTO_NAMES = {
    'md5':    'usmHMACMD5AuthProtocol',
    'sha':    'usmHMACSHAAuthProtocol',
    'sha224': 'usmHMAC128SHA224AuthProtocol',
    'sha256': 'usmHMAC192SHA256AuthProtocol',
    'sha384': 'usmHMAC256SHA384AuthProtocol',
    'sha512': 'usmHMAC384SHA512AuthProtocol',
}
_PRIV_PROTO_NAMES = {
    'des':    'usmDESPrivProtocol',
    '3des':   'usm3DESEDEPrivProtocol',
    'aes':    'usmAesCfb128Protocol',
    'aes128': 'usmAesCfb128Protocol',
    'aes192': 'usmAesCfb192Protocol',
    'aes256': 'usmAesCfb256Protocol',
}

def _resolve_auth_proto(name: str):
    attr = _AUTH_PROTO_NAMES.get(name.lower().strip())
    if not attr:
        return None
    try:
        import pysnmp.hlapi.asyncio as hlapi
        return getattr(hlapi, attr, None)
    except Exception:
        return None

def _resolve_priv_proto(name: str):
    attr = _PRIV_PROTO_NAMES.get(name.lower().strip())
    if not attr:
        return None
    try:
        import pysnmp.hlapi.asyncio as hlapi
        return getattr(hlapi, attr, None)
    except Exception:
        return None


@dataclass
class TonerReading:
    cartridge: str
    level_pct: int
    max_value: int
    current_value: int

@dataclass
class PrinterSnapshot:
    status: str
    status_msg: Optional[str]
    toner_readings: list = field(default_factory=list)
    error_codes: list = field(default_factory=list)
    page_count: Optional[int] = None


class SNMPDriver(ABC):
    PRINTER_STATUS_OID       = "1.3.6.1.2.1.25.3.5.1.1.1"
    PRINTER_DETECT_ERROR_OID = "1.3.6.1.2.1.25.3.5.1.2.1"
    SUPPLY_MAX_OID_BASE      = "1.3.6.1.2.1.43.11.1.1.8.1"
    SUPPLY_LEVEL_OID_BASE    = "1.3.6.1.2.1.43.11.1.1.9.1"
    SUPPLY_DESC_OID_BASE     = "1.3.6.1.2.1.43.11.1.1.6.1"
    PAGE_COUNT_OID           = "1.3.6.1.2.1.43.10.2.1.4.1.1"
    MAX_SUPPLY_ENTRIES = 8

    def __init__(self, ip: str, community: str = "public", port: int = 161,
                 timeout: int = 5, retries: int = 2,
                 snmp_version: int = 2,
                 v3_username: str = "",
                 v3_auth_protocol: str = "",
                 v3_auth_password: str = "",
                 v3_priv_protocol: str = "",
                 v3_priv_password: str = "",
                 v3_context_name: str = ""):
        self.ip = ip
        self.community = community
        self.port = port
        self.timeout = timeout
        self.retries = retries
        self.snmp_version = snmp_version
        self.v3_username = v3_username or ""
        self.v3_auth_protocol = (v3_auth_protocol or "").lower().strip()
        self.v3_auth_password = v3_auth_password or ""
        self.v3_priv_protocol = (v3_priv_protocol or "").lower().strip()
        self.v3_priv_password = v3_priv_password or ""
        self.v3_context_name = v3_context_name or ""

    def _make_auth_data(self):
        if self.snmp_version == 3:
            from pysnmp.hlapi.asyncio import UsmUserData
            kwargs = {}
            if self.v3_auth_protocol:
                proto = _resolve_auth_proto(self.v3_auth_protocol)
                if proto:
                    kwargs["authProtocol"] = proto
            if self.v3_auth_password:
                kwargs["authKey"] = self.v3_auth_password
            if self.v3_priv_protocol:
                proto = _resolve_priv_proto(self.v3_priv_protocol)
                if proto:
                    kwargs["privProtocol"] = proto
            if self.v3_priv_password:
                kwargs["privKey"] = self.v3_priv_password
            return UsmUserData(self.v3_username, **kwargs)
        else:
            from pysnmp.hlapi.asyncio import CommunityData
            mp_model = 0 if self.snmp_version == 1 else 1
            return CommunityData(self.community, mpModel=mp_model)

    def _make_context_data(self):
        from pysnmp.hlapi.asyncio import ContextData
        if self.snmp_version == 3 and self.v3_context_name:
            return ContextData(contextName=self.v3_context_name.encode())
        return ContextData()

    async def _get(self, oid: str) -> Optional[str]:
        try:
            from pysnmp.hlapi.asyncio import (
                getCmd, SnmpEngine,
                UdpTransportTarget, ObjectType, ObjectIdentity
            )
            engine = SnmpEngine()
            if hasattr(UdpTransportTarget, 'create'):
                transport = await UdpTransportTarget.create(
                    (self.ip, self.port),
                    timeout=self.timeout,
                    retries=self.retries
                )
            else:
                transport = UdpTransportTarget(
                    (self.ip, self.port),
                    timeout=self.timeout,
                    retries=self.retries
                )

            error_indication, error_status, error_index, var_binds = await getCmd(
                engine,
                self._make_auth_data(),
                transport,
                self._make_context_data(),
                ObjectType(ObjectIdentity(oid))
            )
            if error_indication or error_status:
                return None
            for name, val in var_binds:
                raw = str(val)
                if 'No Such' in raw or 'No such' in raw:
                    return None
                return raw
        except Exception as e:
            log.debug("snmp_get_failed", ip=self.ip, oid=oid, error=str(e))
            return None

    async def get_status(self) -> str:
        raw = await self._get(self.PRINTER_STATUS_OID)
        if raw is None:
            return "offline"
        # hrPrinterStatus: 1=other, 2=unknown, 3=idle(ready), 4=printing, 5=warmup
        status_map = {
            "1": "online",   # other — many HP/Canon printers use this for "ready"
            "2": "warning",  # unknown state
            "3": "online",   # idle = printer ready, not an error
            "4": "online",   # printing
            "5": "warning",  # warming up
        }
        return status_map.get(raw.strip(), "warning")

    async def _get_error_state_bytes(self) -> tuple:
        """Return (byte0, byte1) of hrPrinterDetectedErrorState (MSB-first BITS encoding).
        byte0: bit2=lowToner(0x20), bit3=noToner(0x10)
        byte1: bit2=markerSupplyMissing(0x20) — cartridge physically absent
        """
        raw = await self._get(self.PRINTER_DETECT_ERROR_OID)
        if not raw:
            return (0, 0)
        try:
            b0 = ord(raw[0]) if len(raw) > 0 else 0
            b1 = ord(raw[1]) if len(raw) > 1 else 0
            return (b0, b1)
        except Exception:
            return (0, 0)

    async def get_toner_readings(self) -> list:
        readings = []
        error_state = None  # fetched at most once per poll

        for i in range(1, self.MAX_SUPPLY_ENTRIES + 1):
            desc_raw  = await self._get(f"{self.SUPPLY_DESC_OID_BASE}.{i}")
            if desc_raw is None:
                continue
            max_raw   = await self._get(f"{self.SUPPLY_MAX_OID_BASE}.{i}")
            level_raw = await self._get(f"{self.SUPPLY_LEVEL_OID_BASE}.{i}")
            if max_raw is None or level_raw is None:
                continue
            try:
                max_val   = int(max_raw)
                level_val = int(level_raw)
            except (ValueError, TypeError):
                continue
            if max_val <= 0:
                continue

            if level_val == -2:
                # Printer has no toner sensor; use error-state bits as fallback.
                if error_state is None:
                    error_state = await self._get_error_state_bytes()
                b0, b1 = error_state
                if b1 & 0x20:           # markerSupplyMissing — cartridge not inserted
                    level_pct = -2
                elif b0 & 0x10:         # noToner — toner depleted
                    level_pct = 0
                elif b0 & 0x20:         # lowToner
                    level_pct = 10
                else:
                    level_pct = -1      # present but level unreadable by sensor
            elif level_val < 0:
                continue
            else:
                level_pct = min(100, max(0, round((level_val / max_val) * 100)))

            cartridge = self._classify_cartridge(desc_raw)
            if cartridge:
                readings.append(TonerReading(
                    cartridge=cartridge,
                    level_pct=level_pct,
                    max_value=max_val,
                    current_value=level_val
                ))
        return readings

    def _classify_cartridge(self, description: str) -> Optional[str]:
        d = description.lower()
        if any(k in d for k in ("black", "bk", "noir", "schwarz", "blk", "mono")):
            return "black"
        if any(k in d for k in ("cyan", "blue")):
            return "cyan"
        if any(k in d for k in ("magenta", "red")):
            return "magenta"
        if any(k in d for k in ("yellow", "gelb", "jaune")):
            return "yellow"
        return None

    async def get_page_count(self) -> Optional[int]:
        raw = await self._get(self.PAGE_COUNT_OID)
        if raw is None:
            return None
        try:
            return int(raw)
        except (ValueError, TypeError):
            return None

    @abstractmethod
    async def get_error_codes(self) -> list:
        ...

    async def poll(self) -> PrinterSnapshot:
        try:
            results = await asyncio.gather(
                self.get_status(),
                self.get_toner_readings(),
                self.get_error_codes(),
                self.get_page_count(),
                return_exceptions=True
            )
            status     = results[0] if not isinstance(results[0], Exception) else "offline"
            toner      = results[1] if not isinstance(results[1], Exception) else []
            errors     = results[2] if not isinstance(results[2], Exception) else []
            page_count = results[3] if not isinstance(results[3], Exception) else None
            return PrinterSnapshot(
                status=status,
                status_msg=", ".join(errors) if errors else None,
                toner_readings=toner,
                error_codes=errors,
                page_count=page_count,
            )
        except Exception as e:
            log.error("poll_error", ip=self.ip, error=str(e))
            return PrinterSnapshot(status="offline", status_msg="Poll failed")
