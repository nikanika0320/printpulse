# PrintPulse — Open-Source Printer Monitoring

> Monitor every printer in your network. Get alerts before toner runs out.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-ready-blue?logo=docker)](https://hub.docker.com/r/nikasarkisov/printpulse)
[![GitHub stars](https://img.shields.io/github/stars/nikasarkisov/printpulse?style=social)](https://github.com/nikasarkisov/printpulse)
[![Version](https://img.shields.io/badge/version-1.0.0-brightgreen)](https://github.com/nikasarkisov/printpulse/releases)

---

**PrintPulse** is a self-hosted printer monitoring system. It polls your network printers via SNMP and gives you a real-time dashboard of toner levels, printer status, and alerts — all in one place.

🌐 **Website:** [printpulse.io](https://printpulse.io) &nbsp;|&nbsp; 📖 **Docs:** [printpulse.io/docs](https://printpulse.io/docs) &nbsp;|&nbsp; 💬 **Support:** [GitHub Issues](https://github.com/nikasarkisov/printpulse/issues)

---

## Features

- **Real-time dashboard** — live status cards for every printer with color-coded alerts
- **Toner monitoring** — track CMYK levels with burn-down predictions (days remaining)
- **Multi-channel alerts** — Email, Slack, Telegram, and custom webhooks
- **SNMP v1 / v2c / v3** — supports HP, Canon, Epson, and any standard-MIB printer
- **PDF reports** — branded status report with one click, ready to email to management
- **Toner replacement log** — who replaced which cartridge and when
- **Audit logs** — complete history of all admin actions
- **Multi-user** — admin and operator roles with per-user access
- **Network scanner** — auto-discover printers on any subnet
- **Starred printers** — pin critical devices to the top of your dashboard
- **Page counter** — track total pages printed per device via SNMP

---

## Quick Start

**Requires:** Docker 24+ and Docker Compose v2

```bash
# 1. Clone the repo
git clone https://github.com/nikasarkisov/printpulse.git
cd printpulse

# 2. Configure (copy and edit the env file)
cp .env.example .env
# Edit .env — at minimum set SECRET_KEY and FIRST_ADMIN_PASSWORD

# 3. Start everything
docker compose up -d
```

Open **http://localhost:3000** → log in with your admin credentials.

**Default login:** `admin@company.local` / password from `.env`

---

## One-Command Server Install (Linux)

```bash
curl -fsSL https://raw.githubusercontent.com/nikasarkisov/printpulse/main/install.sh | bash
```

Installs Docker, configures Nginx + SSL, and starts PrintPulse automatically.

---

## Configuration

| Variable | Default | Description |
|---|---|---|
| `SECRET_KEY` | — | **Required.** 32+ char random string |
| `POSTGRES_PASSWORD` | — | **Required.** Database password |
| `FIRST_ADMIN_EMAIL` | `admin@company.local` | First admin account email |
| `FIRST_ADMIN_PASSWORD` | `Admin1234!` | First admin account password |
| `FRONTEND_URL` | `http://localhost:3000` | Your public domain (for reset-password emails) |
| `LICENSE_KEY` | _(empty)_ | Pro/Enterprise license key — empty = Community tier |

Generate a secure `SECRET_KEY`:
```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

---

## Subscription Tiers

| Plan | Price | Printers | Features |
|---|---|---|---|
| **Community** | Free | Up to 10 | Dashboard, SNMP, email alerts |
| **Professional** | $29/mo | Up to 100 | All alerts, PDF reports, toner log, audit logs |
| **Enterprise** | $99/mo | Unlimited | Everything + API access + priority support |

→ **[View pricing and buy a license at printpulse.io/pricing](https://printpulse.io/pricing)**

To activate a license: paste your key into **Settings → License** inside the app.

---

## Architecture

```
┌──────────────┐   ┌──────────────┐   ┌──────────────┐
│  Next.js 14  │──▶│  FastAPI     │──▶│  PostgreSQL  │
│  Port 3000   │   │  Port 8000   │   │              │
└──────────────┘   └──────┬───────┘   └──────────────┘
                          │
                   ┌──────▼───────┐   ┌──────────────┐
                   │  Celery      │──▶│  Redis       │
                   │  Workers     │   │  Port 6379   │
                   └──────┬───────┘   └──────────────┘
                          │
                   ┌──────▼───────┐
                   │  SNMP Poll   │
                   │  every 60s   │
                   └──────────────┘
```

---

## Supported Printers

| Brand | Support level |
|---|---|
| HP | Full — HP enterprise OIDs + standard Printer MIB |
| Canon | Full — Canon enterprise OIDs + standard Printer MIB |
| Epson | Full — Epson enterprise OIDs + standard Printer MIB |
| Any other | Partial — standard Printer MIB (toner + status) |

---

## Useful Commands

```bash
# View live logs
docker compose logs -f backend
docker compose logs -f worker

# Force poll all printers now
docker compose exec worker celery -A workers.celery_app call workers.tasks.poll_printers.poll_all

# Open database shell
docker compose exec postgres psql -U printwatch printwatch

# Stop everything (keeps data)
docker compose down

# Stop and DELETE all data
docker compose down -v
```

---

## Contributing

Pull requests are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

Found a bug? → [Open an issue](https://github.com/nikasarkisov/printpulse/issues/new?template=bug_report.md)

Have a feature idea? → [Request a feature](https://github.com/nikasarkisov/printpulse/issues/new?template=feature_request.md)

---

## Support

| Plan | Channel |
|---|---|
| Community | [GitHub Issues](https://github.com/nikasarkisov/printpulse/issues) |
| Professional | support@printpulse.io (48h response) |
| Enterprise | support@printpulse.io (8h response) |

---

## License

PrintPulse Community Edition is released under the [MIT License](LICENSE).

Professional and Enterprise features require a valid license key — see [printpulse.io/pricing](https://printpulse.io/pricing).
