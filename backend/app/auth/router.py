import uuid
import pyotp
import qrcode
import io
import base64
import structlog
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.security.rate_limit import limiter
from .service import (
    authenticate_user, create_access_token, hash_password,
    create_reset_token, verify_reset_token,
    create_2fa_token, verify_2fa_token,
    create_setup_2fa_token, verify_setup_2fa_token,
    validate_password_strength,
)
from .schemas import (
    TokenResponse, UserCreate, UserResponse, UserUpdate,
    ForgotPasswordRequest, ResetPasswordRequest,
    TwoFAVerifyRequest, TwoFASetupResponse, TwoFAEnableRequest, TwoFADisableRequest,
)
from .models import User
from .dependencies import get_current_user, require_admin, require_super_admin, ROLE_HIERARCHY

log = structlog.get_logger()
router = APIRouter(prefix="/auth", tags=["auth"])


# ── Login (rate limited: 10/min per IP) ──────────────────────────────────────

@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
async def login(request: Request, form: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    user = await authenticate_user(db, form.username, form.password)
    if not user:
        log.warning("login_failed", email=form.username, ip=request.client.host)
        raise HTTPException(status_code=401, detail="Invalid credentials or account is locked.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is disabled.")

    # 2FA already configured — require the code before issuing full token
    if user.totp_enabled:
        pending = create_2fa_token(str(user.id))
        return TokenResponse(
            access_token="", role=user.role, user_id=str(user.id),
            requires_2fa=True, two_fa_token=pending,
        )

    # 2FA not configured — force user to set it up before accessing the app
    if not user.totp_enabled:
        setup_token = create_setup_2fa_token(str(user.id))
        return TokenResponse(
            access_token="", role=user.role, user_id=str(user.id),
            must_setup_2fa=True, setup_2fa_token=setup_token,
        )

    token = create_access_token(str(user.id), user.role)
    log.info("login_success", user_id=str(user.id), ip=request.client.host)
    return TokenResponse(access_token=token, token_type="bearer", role=user.role, user_id=str(user.id))


# ── 2FA verification after login ─────────────────────────────────────────────

@router.post("/2fa/verify-login", response_model=TokenResponse)
@limiter.limit("10/minute")
async def verify_2fa_login(request: Request, data: TwoFAVerifyRequest, db: AsyncSession = Depends(get_db)):
    user_id = verify_2fa_token(data.two_fa_token)
    if not user_id:
        raise HTTPException(400, "Invalid or expired 2FA session. Please log in again.")

    result = await db.execute(select(User).where(User.id == uuid.UUID(user_id)))
    user = result.scalar_one_or_none()
    if not user or not user.totp_secret:
        raise HTTPException(400, "2FA not configured.")

    totp = pyotp.TOTP(user.totp_secret)
    if not totp.verify(data.code, valid_window=1):
        log.warning("2fa_invalid_code", user_id=user_id)
        raise HTTPException(401, "Invalid 2FA code.")

    token = create_access_token(str(user.id), user.role)
    log.info("2fa_login_success", user_id=user_id)
    return TokenResponse(access_token=token, token_type="bearer", role=user.role, user_id=str(user.id))


# ── Current user ──────────────────────────────────────────────────────────────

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
        err = validate_password_strength(data.password)
        if err:
            raise HTTPException(400, err)
        me_user.hashed_pwd = hash_password(data.password)
    await db.commit()
    await db.refresh(me_user)
    return me_user


# ── Forced 2FA setup (called with setup_2fa_token, before full login) ─────────

@router.get("/2fa/forced-setup")
async def forced_setup_get(setup_token: str, db: AsyncSession = Depends(get_db)):
    """Generate QR code during forced setup — no full auth token needed."""
    user_id = verify_setup_2fa_token(setup_token)
    if not user_id:
        raise HTTPException(400, "Invalid or expired setup session. Please log in again.")
    result = await db.execute(select(User).where(User.id == uuid.UUID(user_id)))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(400, "User not found.")

    secret = pyotp.random_base32()
    user.totp_secret = secret
    await db.commit()

    totp = pyotp.TOTP(secret)
    uri = totp.provisioning_uri(name=user.email, issuer_name="PrintPulse")
    img = qrcode.make(uri)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    qr_b64 = base64.b64encode(buf.getvalue()).decode()
    return {"secret": secret, "qr_uri": f"data:image/png;base64,{qr_b64}"}


@router.post("/2fa/forced-setup", response_model=TokenResponse)
async def forced_setup_confirm(
    setup_token: str,
    data: TwoFAEnableRequest,
    db: AsyncSession = Depends(get_db)
):
    """Verify TOTP code during forced setup and issue a real access token."""
    user_id = verify_setup_2fa_token(setup_token)
    if not user_id:
        raise HTTPException(400, "Invalid or expired setup session. Please log in again.")
    result = await db.execute(select(User).where(User.id == uuid.UUID(user_id)))
    user = result.scalar_one_or_none()
    if not user or not user.totp_secret:
        raise HTTPException(400, "Setup session invalid.")

    totp = pyotp.TOTP(user.totp_secret)
    if not totp.verify(data.code, valid_window=1):
        raise HTTPException(401, "Invalid code. Try again.")

    user.totp_enabled = True
    await db.commit()
    log.info("2fa_forced_setup_complete", user_id=user_id)

    token = create_access_token(str(user.id), user.role)
    return TokenResponse(access_token=token, token_type="bearer", role=user.role, user_id=str(user.id))


# ── 2FA Setup (already logged in — from profile page) ─────────────────────────

@router.get("/2fa/setup", response_model=TwoFASetupResponse)
async def setup_2fa(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Generate a new TOTP secret and QR code for the user to scan."""
    result = await db.execute(select(User).where(User.id == user.id))
    db_user = result.scalar_one_or_none()

    secret = pyotp.random_base32()
    db_user.totp_secret = secret
    await db.commit()

    totp = pyotp.TOTP(secret)
    uri = totp.provisioning_uri(name=db_user.email, issuer_name="PrintPulse")

    # Generate QR code as base64 PNG
    img = qrcode.make(uri)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    qr_b64 = base64.b64encode(buf.getvalue()).decode()

    return TwoFASetupResponse(secret=secret, qr_uri=f"data:image/png;base64,{qr_b64}")


@router.post("/2fa/enable")
async def enable_2fa(data: TwoFAEnableRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Confirm the TOTP code to activate 2FA."""
    result = await db.execute(select(User).where(User.id == user.id))
    db_user = result.scalar_one_or_none()
    if not db_user.totp_secret:
        raise HTTPException(400, "Run /auth/2fa/setup first.")

    totp = pyotp.TOTP(db_user.totp_secret)
    if not totp.verify(data.code, valid_window=1):
        raise HTTPException(400, "Invalid code. Scan the QR again and try.")

    db_user.totp_enabled = True
    await db.commit()
    log.info("2fa_enabled", user_id=str(user.id))
    return {"message": "Two-factor authentication enabled."}


@router.post("/2fa/disable")
async def disable_2fa(data: TwoFADisableRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Disable 2FA after verifying current code."""
    result = await db.execute(select(User).where(User.id == user.id))
    db_user = result.scalar_one_or_none()
    if not db_user.totp_enabled:
        raise HTTPException(400, "2FA is not enabled.")

    totp = pyotp.TOTP(db_user.totp_secret)
    if not totp.verify(data.code, valid_window=1):
        raise HTTPException(400, "Invalid code.")

    db_user.totp_enabled = False
    db_user.totp_secret = None
    await db.commit()
    log.info("2fa_disabled", user_id=str(user.id))
    return {"message": "Two-factor authentication disabled."}


# ── Password reset (rate limited: 3/hour per IP) ──────────────────────────────

@router.post("/forgot-password")
@limiter.limit("3/hour")
async def forgot_password(request: Request, data: ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    from sqlalchemy import select as sa_select
    from app.config import get_settings

    result = await db.execute(sa_select(User).where(User.email == data.email, User.is_active == True))
    user = result.scalar_one_or_none()
    # Always return 200 — prevents email enumeration
    if not user:
        return {"message": "If that email exists, a reset link has been sent."}

    token = create_reset_token(user.email)
    settings = get_settings()
    reset_url = f"{settings.frontend_url}/reset-password?token={token}"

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
  We received a request to reset your PrintPulse password.
  This link expires in 1 hour.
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
  If you did not request this, ignore this email — your password will not change.
</p>"""
            html = _email_wrapper("Password Reset Request", date_str, body)
            cfg = ch_row.config
            msg = MIMEMultipart("alternative")
            msg["From"] = cfg.get("from", cfg.get("username", ""))
            msg["To"] = user.email
            msg["Subject"] = "[PrintPulse] Password Reset Request"
            msg.attach(MIMEText("Reset your password by visiting the link sent to your email.", "plain"))
            msg.attach(MIMEText(html, "html"))
            await aiosmtplib.send(
                msg, hostname=cfg.get("host", ""), port=int(cfg.get("port", 587)),
                username=cfg.get("username", ""), password=cfg.get("password", ""),
                start_tls=True,
            )
    except Exception as e:
        log.warning("reset_email_failed", error=str(e))

    # Log only that a reset was requested — NOT the token itself
    log.info("password_reset_requested", email=user.email)
    return {"message": "If that email exists, a reset link has been sent."}


@router.post("/reset-password")
@limiter.limit("5/hour")
async def reset_password(request: Request, data: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    from sqlalchemy import select as sa_select
    email = verify_reset_token(data.token)
    if not email:
        raise HTTPException(400, "Invalid or expired reset link. Please request a new one.")

    err = validate_password_strength(data.password)
    if err:
        raise HTTPException(400, err)

    result = await db.execute(sa_select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(400, "User not found.")
    user.hashed_pwd = hash_password(data.password)
    await db.commit()
    log.info("password_reset_success", email=email)
    return {"message": "Password updated. You can now log in."}


# ── Admin user management ─────────────────────────────────────────────────────

@router.get("/users", response_model=list[UserResponse])
async def list_users(db: AsyncSession = Depends(get_db), _: User = Depends(require_admin)):
    result = await db.execute(select(User))
    return result.scalars().all()


@router.post("/users", response_model=UserResponse)
async def create_user(data: UserCreate, db: AsyncSession = Depends(get_db), admin: User = Depends(require_admin)):
    from .dependencies import role_level
    err = validate_password_strength(data.password)
    if err:
        raise HTTPException(400, err)
    # Admins can only create users at lower role levels than themselves
    if role_level(data.role) >= role_level(admin.role):
        raise HTTPException(403, f"You cannot create a user with role '{data.role}'. Your role: '{admin.role}'")
    if data.role not in ROLE_HIERARCHY:
        raise HTTPException(400, f"Invalid role. Must be one of: {', '.join(ROLE_HIERARCHY)}")
    existing = await db.execute(select(User).where(User.email == data.email))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Email already registered")
    user = User(email=data.email, full_name=data.full_name, hashed_pwd=hash_password(data.password), role=data.role)
    db.add(user)
    await db.commit()
    await db.refresh(user)
    log.info("user_created", by=admin.email, new_user=data.email, role=data.role)
    return user


@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_user(user_id: uuid.UUID, data: UserUpdate, db: AsyncSession = Depends(get_db), admin: User = Depends(require_admin)):
    from .dependencies import role_level
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    if data.full_name is not None:
        user.full_name = data.full_name
    if data.role is not None:
        # Only super_admin can assign super_admin role
        if data.role == "super_admin" and admin.role != "super_admin":
            raise HTTPException(403, "Only a super_admin can assign the super_admin role.")
        # Cannot assign a role equal to or higher than your own (except super_admin assigning super_admin)
        if role_level(data.role) >= role_level(admin.role) and admin.role != "super_admin":
            raise HTTPException(403, f"You cannot assign the '{data.role}' role. Your role: '{admin.role}'")
        if data.role not in ROLE_HIERARCHY:
            raise HTTPException(400, f"Invalid role.")
        user.role = data.role
    if data.is_active is not None:
        user.is_active = data.is_active
    if data.password is not None:
        err = validate_password_strength(data.password)
        if err:
            raise HTTPException(400, err)
        user.hashed_pwd = hash_password(data.password)
    await db.commit()
    await db.refresh(user)
    log.info("user_updated", by=admin.email, user_id=str(user_id))
    return user


@router.delete("/users/{user_id}")
async def delete_user(user_id: uuid.UUID, db: AsyncSession = Depends(get_db), admin: User = Depends(require_admin)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    await db.delete(user)
    await db.commit()
    log.info("user_deleted", by=admin.email, user_id=str(user_id))
    return {"status": "deleted"}


@router.post("/users/{user_id}/reset-2fa")
async def admin_reset_2fa(user_id: uuid.UUID, db: AsyncSession = Depends(get_db), admin: User = Depends(require_admin)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    user.totp_secret = None
    user.totp_enabled = False
    await db.commit()
    log.info("admin_reset_2fa", by=admin.email, target=user.email)
    return {"message": f"2FA has been reset for {user.email}"}


@router.post("/users/{user_id}/unlock")
async def admin_unlock_user(user_id: uuid.UUID, db: AsyncSession = Depends(get_db), admin: User = Depends(require_admin)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    user.failed_login_attempts = 0
    user.locked_until = None
    await db.commit()
    log.info("admin_unlock_user", by=admin.email, target=user.email)
    return {"message": f"{user.email} has been unlocked"}


@router.post("/users/{user_id}/reset-password")
async def admin_reset_password(user_id: uuid.UUID, data: ResetPasswordRequest, db: AsyncSession = Depends(get_db), admin: User = Depends(require_admin)):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    err = validate_password_strength(data.password)
    if err:
        raise HTTPException(400, err)
    user.hashed_pwd = hash_password(data.password)
    await db.commit()
    log.info("admin_reset_password", by=admin.email, target=user.email)
    return {"message": f"Password updated for {user.email}"}


# ── Super-admin only ──────────────────────────────────────────────────────────

@router.get("/roles")
async def list_roles(_: User = Depends(require_super_admin)):
    """Return all available roles with descriptions."""
    return [
        {"role": "viewer",      "label": "Viewer",      "description": "Read-only dashboard access. Cannot take any actions."},
        {"role": "operator",    "label": "Operator",    "description": "View dashboard, acknowledge and resolve alerts."},
        {"role": "technician",  "label": "Technician",  "description": "Manage printers, log toner replacements, force poll."},
        {"role": "admin",       "label": "Admin",       "description": "Manage users (up to operator level), printers, alerts, view audit logs."},
        {"role": "super_admin", "label": "Super Admin", "description": "Full system access. Manage all users and roles, control 2FA policy, manage license."},
    ]


@router.patch("/users/{user_id}/role")
async def set_user_role(
    user_id: uuid.UUID,
    body: dict,
    db: AsyncSession = Depends(get_db),
    sa: User = Depends(require_super_admin)
):
    """Only super_admin can assign or change any role."""
    new_role = body.get("role", "")
    if new_role not in ROLE_HIERARCHY:
        raise HTTPException(400, f"Invalid role. Must be one of: {', '.join(ROLE_HIERARCHY)}")
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == sa.id:
        raise HTTPException(400, "Cannot change your own role.")
    old_role = user.role
    user.role = new_role
    await db.commit()
    log.info("role_changed", by=sa.email, target=user.email, from_role=old_role, to_role=new_role)
    return {"message": f"Role updated to {new_role}"}
