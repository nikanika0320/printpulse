#!/bin/bash
# PrintPulse — One-Command Server Installer
# Supports Ubuntu 20.04 / 22.04 / 24.04 and Debian 11/12
# Usage: curl -fsSL https://raw.githubusercontent.com/nikasarkisov/printpulse/main/install.sh | bash

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

print_header() {
  echo -e "\n${BOLD}${BLUE}PrintPulse Installer${NC}"
  echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"
}

step() { echo -e "${GREEN}[✓]${NC} $1"; }
info() { echo -e "${BLUE}[i]${NC} $1"; }
warn() { echo -e "${YELLOW}[!]${NC} $1"; }
error() { echo -e "${RED}[✗]${NC} $1"; exit 1; }

print_header

# ── Root check ────────────────────────────────────────
if [ "$EUID" -ne 0 ]; then
  error "Please run as root: sudo bash install.sh"
fi

# ── Collect info ──────────────────────────────────────
echo -e "${BOLD}Let's set up PrintPulse on this server.${NC}\n"

read -p "Your domain name (e.g. printpulse.yourdomain.com): " DOMAIN
read -p "Admin email address: " ADMIN_EMAIL
read -s -p "Admin password (min 8 chars): " ADMIN_PASSWORD; echo
read -p "Email for SSL certificate (Let's Encrypt): " SSL_EMAIL

if [ -z "$DOMAIN" ] || [ -z "$ADMIN_EMAIL" ] || [ -z "$ADMIN_PASSWORD" ]; then
  error "All fields are required."
fi

if [ ${#ADMIN_PASSWORD} -lt 8 ]; then
  error "Admin password must be at least 8 characters."
fi

INSTALL_DIR="/opt/printpulse"
SECRET_KEY=$(python3 -c "import secrets; print(secrets.token_hex(32))" 2>/dev/null || openssl rand -hex 32)
DB_PASSWORD=$(python3 -c "import secrets; print(secrets.token_hex(16))" 2>/dev/null || openssl rand -hex 16)
LICENSE_SECRET=$(python3 -c "import secrets; print(secrets.token_hex(32))" 2>/dev/null || openssl rand -hex 32)

# ── Install Docker ────────────────────────────────────
if ! command -v docker &>/dev/null; then
  info "Installing Docker..."
  curl -fsSL https://get.docker.com | sh
  systemctl enable docker
  systemctl start docker
  step "Docker installed"
else
  step "Docker already installed"
fi

if ! command -v docker-compose &>/dev/null && ! docker compose version &>/dev/null 2>&1; then
  info "Installing Docker Compose..."
  apt-get install -y docker-compose-plugin
  step "Docker Compose installed"
else
  step "Docker Compose already installed"
fi

# ── Install Nginx + Certbot ───────────────────────────
info "Installing Nginx and Certbot..."
apt-get update -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx
step "Nginx and Certbot installed"

# ── Download PrintPulse ───────────────────────────────
info "Downloading PrintPulse..."
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"
curl -fsSL "https://raw.githubusercontent.com/nikasarkisov/printpulse/main/docker-compose.prod.yml" -o docker-compose.yml
step "Downloaded docker-compose.yml"

# ── Write .env ────────────────────────────────────────
cat > .env << EOF
POSTGRES_DB=printwatch
POSTGRES_USER=printwatch
POSTGRES_PASSWORD=$DB_PASSWORD
DATABASE_URL=postgresql+asyncpg://printwatch:$DB_PASSWORD@postgres:5432/printwatch
REDIS_URL=redis://redis:6379/0
SECRET_KEY=$SECRET_KEY
ACCESS_TOKEN_EXPIRE_MINUTES=60
FIRST_ADMIN_EMAIL=$ADMIN_EMAIL
FIRST_ADMIN_PASSWORD=$ADMIN_PASSWORD
FRONTEND_URL=https://$DOMAIN
LICENSE_KEY=
LICENSE_SIGNING_SECRET=$LICENSE_SECRET
EOF
step "Configuration written to $INSTALL_DIR/.env"

# ── Configure Nginx ───────────────────────────────────
info "Configuring Nginx..."
cat > /etc/nginx/sites-available/printpulse << NGINX
server {
    listen 80;
    server_name $DOMAIN;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
    location ~ ^/(auth|printers|monitoring|alerts|audit|license)/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
    }
    location /ws {
        proxy_pass http://127.0.0.1:8000/ws;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600s;
    }
    client_max_body_size 10M;
}
NGINX

ln -sf /etc/nginx/sites-available/printpulse /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
step "Nginx configured"

# ── SSL Certificate ───────────────────────────────────
info "Obtaining SSL certificate for $DOMAIN..."
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$SSL_EMAIL" --redirect
step "SSL certificate obtained"

# ── Pull and start containers ─────────────────────────
info "Starting PrintPulse containers..."
cd "$INSTALL_DIR"
docker compose pull
docker compose up -d
step "Containers started"

# ── Wait for backend ──────────────────────────────────
info "Waiting for backend to be ready..."
for i in $(seq 1 30); do
  if curl -sf http://localhost:8000/health > /dev/null 2>&1; then
    step "Backend is healthy"
    break
  fi
  sleep 2
done

# ── Done ─────────────────────────────────────────────
echo -e "\n${BOLD}${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "  PrintPulse is running!"
echo -e "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "  URL:       ${BOLD}https://$DOMAIN${NC}"
echo -e "  Email:     ${BOLD}$ADMIN_EMAIL${NC}"
echo -e "  Password:  ${BOLD}$ADMIN_PASSWORD${NC}"
echo -e ""
echo -e "  Config:    $INSTALL_DIR/.env"
echo -e "  Logs:      cd $INSTALL_DIR && docker compose logs -f"
echo -e ""
echo -e "  ${YELLOW}Save your admin password — it's shown here only once.${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"
