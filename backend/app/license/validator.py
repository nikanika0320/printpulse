"""
License key validator.

License keys are signed JWT tokens.
- The LICENSE_SIGNING_SECRET in .env is YOUR private secret (you sign keys with it).
- Customers paste their LICENSE_KEY into the app.
- The app validates the key using the same secret.

Tiers:
  community   — free, up to 10 printers
  pro         — $29/mo, up to 100 printers, all features
  enterprise  — $99/mo, unlimited printers, all features + api
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional
from jose import jwt, JWTError

from app.config import get_settings


TIER_LIMITS = {
    "community": {
        "max_printers": 10,
        "pdf_reports": False,
        "toner_tracking": False,
        "audit_logs": False,
        "all_alerts": False,
        "api_access": False,
    },
    "pro": {
        "max_printers": 100,
        "pdf_reports": True,
        "toner_tracking": True,
        "audit_logs": True,
        "all_alerts": True,
        "api_access": False,
    },
    "enterprise": {
        "max_printers": -1,       # -1 = unlimited
        "pdf_reports": True,
        "toner_tracking": True,
        "audit_logs": True,
        "all_alerts": True,
        "api_access": True,
    },
}


class LicenseInfo:
    def __init__(self, tier: str, company: str, email: str,
                 expires_at: Optional[datetime], raw: dict):
        self.tier        = tier
        self.company     = company
        self.email       = email
        self.expires_at  = expires_at
        self.raw         = raw
        self.limits      = TIER_LIMITS.get(tier, TIER_LIMITS["community"])

    @property
    def is_expired(self) -> bool:
        if not self.expires_at:
            return False
        return datetime.now(timezone.utc) > self.expires_at

    @property
    def max_printers(self) -> int:
        return self.limits["max_printers"]

    @property
    def unlimited_printers(self) -> bool:
        return self.max_printers == -1

    def has_feature(self, feature: str) -> bool:
        return bool(self.limits.get(feature, False))

    def to_dict(self) -> dict:
        return {
            "tier":            self.tier,
            "company":         self.company,
            "email":           self.email,
            "expires_at":      self.expires_at.isoformat() if self.expires_at else None,
            "is_expired":      self.is_expired,
            "max_printers":    self.max_printers if self.max_printers != -1 else "unlimited",
            "features":        self.limits,
        }


_COMMUNITY = LicenseInfo(
    tier="community",
    company="",
    email="",
    expires_at=None,
    raw={},
)


def get_license() -> LicenseInfo:
    settings = get_settings()
    key      = settings.license_key.strip()
    secret   = settings.license_signing_secret.strip()

    if not key:
        return _COMMUNITY

    try:
        payload = jwt.decode(key, secret, algorithms=["HS256"])
    except JWTError:
        return _COMMUNITY

    tier     = payload.get("tier", "community")
    exp_ts   = payload.get("exp")
    exp_dt   = datetime.fromtimestamp(exp_ts, tz=timezone.utc) if exp_ts else None

    info = LicenseInfo(
        tier=tier if tier in TIER_LIMITS else "community",
        company=payload.get("company", ""),
        email=payload.get("email", ""),
        expires_at=exp_dt,
        raw=payload,
    )

    # Expired key falls back to community
    if info.is_expired:
        return _COMMUNITY

    return info
