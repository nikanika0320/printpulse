from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.database import get_db
from .service import authenticate_user, create_access_token, hash_password, create_reset_token, verify_reset_token
from .schemas import TokenResponse, UserCreate, UserResponse, UserUpdate, ForgotPasswordRequest, ResetPasswordRequest
from .models import User
from .dependencies import get_current_user, require_admin
import uuid

router = APIRouter(prefix="/auth", tags=["auth"])

@router.post("/login", response_model=TokenResponse)
async def login(form: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    user = await authenticate_user(db, form.username, form.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_access_token(str(user.id), user.role)
    return TokenResponse(access_token=token, token_type="bearer", role=user.role, user_id=str(user.id))

@router.get("/me", response_model=UserResponse)
async def me(user: User = Depends(get_current_user)):
    return user

@router.patch("/me", response_model=UserResponse)
async def update_me(data: UserUpdate, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(select(User).where(User.id == user.id))
    me_user = result.scalar_one_or_none()
    if not me_user:
        raise HTTPException(404, "User not found")
    if data.full_name is not None:
        me_user.full_name = data.full_name
    if data.password is not None:
        me_user.hashed_pwd = hash_password(data.password)
    await db.commit()
    await db.refresh(me_user)
    return me_user

@router.post("/forgot-password")
async def forgot_password(data: ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    from sqlalchemy import select as sa_select
    from app.config import get_settings
    import structlog
    log = structlog.get_logger()

    result = await db.execute(sa_select(User).where(User.email == data.email, User.is_active == True))
    user = result.scalar_one_or_none()
    # Always return 200 to prevent email enumeration attacks
    if not user:
        return {"message": "If that email exists, a reset link has been sent."}

    token = create_reset_token(user.email)
    settings = get_settings()
    reset_url = f"{settings.frontend_url}/reset-password?token={token}"

    # Try to send via configured email channel
    try:
        from app.alerts.models import NotificationChannel
        ch_row = (await db.execute(
            sa_select(NotificationChannel).where(
                NotificationChannel.channel == "email",
                NotificationChannel.is_active == True,
            )
        )).scalar_one_or_none()

        if ch_row:
            from app.notifications.email_templates import _email_wrapper
            import aiosmtplib
            from email.mime.text import MIMEText
            from email.mime.multipart import MIMEMultipart
            from datetime import datetime, timezone

            date_str = datetime.now(timezone.utc).strftime('%B %d, %Y')
            body = f"""
<p style="margin:0 0 16px;font-size:14px;color:#CBD5E1;">
  We received a request to reset the password for your PrintPulse account.
</p>
<div style="text-align:center;margin:28px 0;">
  <a href="{reset_url}"
     style="background-color:#1D9E75;color:#ffffff;text-decoration:none;
            padding:14px 28px;border-radius:8px;font-size:14px;font-weight:600;
            display:inline-block;">
    Reset My Password
  </a>
</div>
<p style="margin:16px 0 0;font-size:12px;color:#64748B;">
  This link expires in 1 hour. If you did not request a reset, ignore this email.
</p>
<p style="margin:8px 0 0;font-size:11px;color:#475569;word-break:break-all;">
  Or copy this link: {reset_url}
</p>"""
            html = _email_wrapper("Password Reset Request", date_str, body)
            cfg = ch_row.config
            msg = MIMEMultipart("alternative")
            msg["From"] = cfg.get("from", cfg.get("username", ""))
            msg["To"] = user.email
            msg["Subject"] = "[PrintPulse] Password Reset Request"
            msg.attach(MIMEText(f"Reset your password: {reset_url}", "plain"))
            msg.attach(MIMEText(html, "html"))
            await aiosmtplib.send(
                msg, hostname=cfg.get("host", ""), port=int(cfg.get("port", 587)),
                username=cfg.get("username", ""), password=cfg.get("password", ""),
                start_tls=True,
            )
    except Exception as e:
        log.warning("reset_email_failed", error=str(e))

    # Always log the URL server-side so admins can retrieve it if email fails
    log.info("password_reset_requested", email=user.email, reset_url=reset_url)
    return {"message": "If that email exists, a reset link has been sent."}


@router.post("/reset-password")
async def reset_password(data: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    from sqlalchemy import select as sa_select
    email = verify_reset_token(data.token)
    if not email:
        raise HTTPException(400, "Invalid or expired reset link. Please request a new one.")
    if len(data.password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters.")
    result = await db.execute(sa_select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(400, "User not found.")
    user.hashed_pwd = hash_password(data.password)
    await db.commit()
    return {"message": "Password updated. You can now log in."}


@router.get("/users", response_model=list[UserResponse])
async def list_users(db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(User))
    return result.scalars().all()

@router.post("/users", response_model=UserResponse)
async def create_user(data: UserCreate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    existing = await db.execute(select(User).where(User.email == data.email))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Email already registered")
    user = User(email=data.email, full_name=data.full_name, hashed_pwd=hash_password(data.password), role=data.role)
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user

@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_user(user_id: uuid.UUID, data: UserUpdate, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    if data.full_name is not None:
        user.full_name = data.full_name
    if data.role is not None:
        user.role = data.role
    if data.is_active is not None:
        user.is_active = data.is_active
    if data.password is not None:
        user.hashed_pwd = hash_password(data.password)
    await db.commit()
    await db.refresh(user)
    return user

@router.delete("/users/{user_id}")
async def delete_user(user_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    await db.delete(user)
    await db.commit()
    return {"status": "deleted"}
