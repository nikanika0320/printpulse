from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
import structlog

from app.database import engine, Base
from app.auth.router import router as auth_router
from app.printers.router import router as printers_router
from app.monitoring.router import router as monitoring_router
from app.alerts.router import router as alerts_router
from app.audit.router import router as audit_router
from app.license.router import router as license_router
from app.websockets.hub import hub
from app.auth.service import decode_token
from app.security.rate_limit import limiter
from app.security.headers import SecurityHeadersMiddleware
from app.config import get_settings

log = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await _seed_admin()
    yield


app = FastAPI(
    title="PrintPulse API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None,      # Disable Swagger in production
    redoc_url=None,
)

# Rate limiter
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Security headers
app.add_middleware(SecurityHeadersMiddleware)

# CORS — only allow the configured frontend origin
settings = get_settings()
allowed_origins = [
    settings.frontend_url,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)

app.include_router(auth_router)
app.include_router(printers_router)
app.include_router(monitoring_router)
app.include_router(alerts_router)
app.include_router(audit_router)
app.include_router(license_router)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket, token: str = ""):
    payload = decode_token(token) if token else None
    if not payload:
        await ws.close(code=4001)
        return
    await hub.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        hub.disconnect(ws)


async def _seed_admin():
    from app.database import AsyncSessionLocal
    from app.auth.models import User
    from app.auth.service import hash_password
    from sqlalchemy import select
    s = get_settings()
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(User).where(User.email == s.first_admin_email))
        if not result.scalar_one_or_none():
            admin = User(
                email=s.first_admin_email,
                full_name="System Admin",
                hashed_pwd=hash_password(s.first_admin_password),
                role="super_admin"
            )
            db.add(admin)
            await db.commit()
            log.info("admin_seeded", email=s.first_admin_email)
