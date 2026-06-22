"""
License Key Generator — run this on YOUR server to issue license keys to customers.
Customers never run or see this script.

Usage:
    python generate_key.py --tier pro --company "Acme Corp" --email billing@acme.com --days 365

Requires: pip install python-jose
"""

import argparse
from datetime import datetime, timedelta, timezone
from jose import jwt

# ── CHANGE THIS to your actual LICENSE_SIGNING_SECRET from .env ──────────────
SIGNING_SECRET = "CHANGE_ME_keep_this_very_secret"
# ─────────────────────────────────────────────────────────────────────────────

TIER_PRINTER_LIMITS = {
    "community":  10,
    "pro":        100,
    "enterprise": -1,
}


def generate_license(tier: str, company: str, email: str, days: int) -> str:
    if tier not in TIER_PRINTER_LIMITS:
        raise ValueError(f"Unknown tier: {tier}. Must be one of {list(TIER_PRINTER_LIMITS)}")

    now    = datetime.now(timezone.utc)
    expiry = now + timedelta(days=days)

    payload = {
        "tier":         tier,
        "company":      company,
        "email":        email,
        "max_printers": TIER_PRINTER_LIMITS[tier],
        "iat":          int(now.timestamp()),
        "exp":          int(expiry.timestamp()),
    }

    return jwt.encode(payload, SIGNING_SECRET, algorithm="HS256")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate a PrintPulse license key")
    parser.add_argument("--tier",    required=True, choices=["community", "pro", "enterprise"])
    parser.add_argument("--company", required=True, help="Customer company name")
    parser.add_argument("--email",   required=True, help="Customer billing email")
    parser.add_argument("--days",    type=int, default=365, help="License validity in days (default: 365)")
    args = parser.parse_args()

    key = generate_license(args.tier, args.company, args.email, args.days)

    print(f"\n{'='*60}")
    print(f"  PrintPulse License Key")
    print(f"{'='*60}")
    print(f"  Tier:    {args.tier.upper()}")
    print(f"  Company: {args.company}")
    print(f"  Email:   {args.email}")
    print(f"  Expires: {(datetime.now(timezone.utc) + timedelta(days=args.days)).strftime('%Y-%m-%d')}")
    print(f"{'='*60}\n")
    print(key)
    print()
