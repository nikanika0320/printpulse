from .base import SNMPDriver

class CanonDriver(SNMPDriver):
    async def get_error_codes(self) -> list:
        raw = await self._get(self.PRINTER_DETECT_ERROR_OID)
        if raw is None: return []
        try:
            val = int(raw) if raw.strip().isdigit() else 0
            bit_map = {0:"low_paper",1:"no_paper",2:"low_toner",3:"no_toner",4:"door_open",5:"jammed",6:"offline",7:"service_required"}
            return [label for bit, label in bit_map.items() if val & (1 << (7 - bit))]
        except Exception: return []
