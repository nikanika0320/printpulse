from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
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

log = structlog.get_logger()

@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await _seed_admin()
    yield

app = FastAPI(title="PrintWatch API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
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
    from app.config import get_settings
    from sqlalchemy import select
    settings = get_settings()
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(User).where(User.email == settings.first_admin_email))
        if not result.scalar_one_or_none():
            admin = User(
                email=settings.first_admin_email,
                full_name="System Admin",
                hashed_pwd=hash_password(settings.first_admin_password),
                role="admin"
            )
            db.add(admin)
            await db.commit()
            log.info("admin_seeded", email=settings.first_admin_email)
