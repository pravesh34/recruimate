"""Authentication endpoints: register, login, refresh, logout, session list."""
from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from ..config import settings
from ..core import ratelimit
from ..core.auth import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    is_session_active,
    legacy_hash_refresh_token,
    password_strength_errors,
    refresh_token_expiry,
    verify_password,
)
from ..database.models import AuthSession, User, VerificationCode, get_db
from ..services.verification import channel_available, send_code
from .deps import get_current_user

router = APIRouter(prefix="/api/auth", tags=["auth"])


# --------------------------------------------------------------------------- #
# Schemas
# --------------------------------------------------------------------------- #
class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    display_name: str = Field(default="", max_length=120)
    password: str = Field(default="", max_length=128)


class CompleteRegistrationRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    code: str = Field(min_length=6, max_length=6)
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(default="", max_length=120)


class LoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=1, max_length=128)


class VerificationRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    channel: str = Field(pattern="^(email|sms)$")
    code: str = Field(min_length=6, max_length=6)


def _email_code(db: Session, user_id: int) -> tuple[VerificationCode, str]:
    """Create a short lived pending-registration code. Caller sends it."""
    code = f"{secrets.randbelow(1_000_000):06d}"
    now = dt.datetime.now(dt.timezone.utc)
    for old in db.query(VerificationCode).filter(
        VerificationCode.user_id == user_id,
        VerificationCode.channel == "email",
        VerificationCode.consumed_at.is_(None),
    ).all():
        old.consumed_at = now
    record = VerificationCode(
        user_id=user_id,
        channel="email",
        code_hash=hashlib.sha256(code.encode()).hexdigest(),
        expires_at=now + dt.timedelta(minutes=settings.auth_otp_expiry_minutes),
    )
    db.add(record)
    return record, code


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def user_to_dict(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "display_name": user.display_name,
        "role": user.role,
        "is_active": user.is_active,
        "is_demo": user.is_demo,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
        "email_verified": bool(user.email_verified),
        "phone_number": user.phone_number,
        "phone_verified": bool(user.phone_verified),
    }


def _issue_tokens(
    db: Session,
    user: User,
    request: Request | None = None,
    family_id: str | None = None,
) -> dict:
    """Create an access token plus a persisted refresh session."""
    access_token, expires_in = create_access_token(user.id, user.role, user.email)

    refresh_token = generate_refresh_token()
    session = AuthSession(
        user_id=user.id,
        token_hash=hash_refresh_token(refresh_token),
        # A fresh login starts a new session family; a refresh reuses the
        # parent's family id so replay detection can revoke the whole chain.
        family_id=family_id or secrets.token_urlsafe(16),
        expires_at=refresh_token_expiry(),
        user_agent=(request.headers.get("user-agent", "")[:512] if request else ""),
        ip_address=(request.client.host[:64] if request and request.client else ""),
    )
    db.add(session)
    db.commit()

    user.last_login_at = dt.datetime.now(dt.timezone.utc)
    db.commit()

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "expires_in": expires_in,
        "user": user_to_dict(user),
    }


def _find_user(db: Session, email: str) -> User | None:
    return db.query(User).filter(User.email == email.strip().lower()).first()


def _revoke_family(db: Session, session: AuthSession) -> None:
    """Revoke every session in the same login/refresh family.

    Sessions created before ``family_id`` existed have an empty family id;
    for those fall back to revoking all of the user's sessions, which is the
    conservative response to a replayed token.
    """
    now = dt.datetime.now(dt.timezone.utc)
    if session.family_id:
        rows = (
            db.query(AuthSession)
            .filter(AuthSession.user_id == session.user_id)
            .filter(AuthSession.family_id == session.family_id)
            .filter(AuthSession.revoked_at.is_(None))
            .all()
        )
    else:
        rows = (
            db.query(AuthSession)
            .filter(AuthSession.user_id == session.user_id)
            .filter(AuthSession.revoked_at.is_(None))
            .all()
        )
    for row in rows:
        row.revoked_at = now
    db.commit()


# --------------------------------------------------------------------------- #
# Endpoints
# --------------------------------------------------------------------------- #
@router.get("/status")
def auth_status(db: Session = Depends(get_db)):
    """Report whether the account system is switched on."""
    return {
        "auth_enabled": bool(settings.auth_enabled),
        "demo_accounts": db.query(User).filter(User.is_demo.is_(True)).count(),
        "verification": {
            "email": bool(settings.auth_verify_email_enabled and channel_available("email")),
            "email_ready": channel_available("email"),
            "sms": bool(settings.auth_verify_sms_enabled and channel_available("sms")),
            "sms_ready": channel_available("sms"),
        },
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    """Start email-first registration and send a one-time code."""
    rate_key = ratelimit.key_for(request.client.host if request.client else "", payload.email)
    locked, retry_after = ratelimit.is_locked(rate_key)
    if locked:
        raise HTTPException(429, f"Too many attempts. Try again in {retry_after} seconds.")

    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(400, "Enter a valid email address.")

    verification_on = settings.auth_verify_email_enabled and channel_available("email")
    existing = _find_user(db, email)
    if existing is not None:
        if existing.password_hash or not verification_on:
            raise HTTPException(409, "An account with that email already exists.")
        # A registration that is still pending (the code expired or never
        # arrived): issue a fresh code instead of stranding the candidate.
        record, code = _email_code(db, existing.id)
        try:
            send_code("email", email, code)
            db.commit()
        except Exception as exc:
            db.rollback()
            raise HTTPException(502, "Could not send the email verification code.") from exc
        return {"verification_required": ["email"], "email": email}
    if settings.auth_verify_email_enabled and not channel_available("email"):
        raise HTTPException(503, "Email verification is enabled, but SMTP is not configured.")
    if not settings.auth_verify_email_enabled:
        errors = password_strength_errors(payload.password)
        if errors:
            raise HTTPException(400, " ".join(errors))
        user = User(
            email=email,
            display_name=(payload.display_name.strip() or email.split("@")[0])[:120],
            password_hash=hash_password(payload.password),
            role="candidate",
            is_local=False,
            is_active=True,
            is_demo=False,
            # Verification is off, so this account is trusted from the start.
            email_verified=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return _issue_tokens(db, user, request)
    user = User(
        email=email,
        display_name=(payload.display_name.strip() or email.split("@")[0])[:120],
        password_hash="",
        role="candidate",
        is_local=True,
        is_active=True,
        is_demo=False,
        email_verified=False,
        phone_verified=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    record, code = _email_code(db, user.id)
    try:
        send_code("email", email, code)
        db.commit()
    except Exception as exc:
        db.rollback()
        pending_user = _find_user(db, email)
        if pending_user and not pending_user.password_hash:
            db.delete(pending_user)
            db.commit()
        raise HTTPException(502, "Could not send the email verification code.") from exc
    return {"verification_required": ["email"], "email": email}


@router.post("/register/complete", status_code=status.HTTP_201_CREATED)
def complete_registration(payload: CompleteRegistrationRequest, request: Request, db: Session = Depends(get_db)):
    """Verify the emailed code, set the password, and create the account."""
    email = payload.email.strip().lower()
    user = _find_user(db, email)
    if user is None or user.password_hash:
        raise HTTPException(400, "Start account creation again to request a new code.")
    now = dt.datetime.now(dt.timezone.utc)
    record = (
        db.query(VerificationCode)
        .filter(VerificationCode.user_id == user.id, VerificationCode.channel == "email")
        .filter(VerificationCode.consumed_at.is_(None))
        .order_by(VerificationCode.id.desc())
        .first()
    )
    if record is None or record.expires_at.replace(tzinfo=dt.timezone.utc) < now:
        raise HTTPException(400, "That verification code has expired. Request a new code.")
    if not hmac.compare_digest(record.code_hash, hashlib.sha256(payload.code.encode()).hexdigest()):
        raise HTTPException(400, "That verification code is incorrect.")
    errors = password_strength_errors(payload.password)
    if errors:
        raise HTTPException(400, " ".join(errors))
    record.consumed_at = now
    user.display_name = (payload.display_name.strip() or email.split("@")[0])[:120]
    user.password_hash = hash_password(payload.password)
    user.is_local = False
    user.email_verified = True
    db.commit()
    return _issue_tokens(db, user, request)


@router.post("/verify")
def verify_registration(payload: VerificationRequest, request: Request, db: Session = Depends(get_db)):
    """Verify a registration channel, then sign in when every required channel is verified."""
    user = _find_user(db, payload.email)
    if user is None:
        raise HTTPException(400, "Registration details were not found. Create your account again.")
    if (payload.channel == "email" and (not settings.auth_verify_email_enabled or not channel_available("email"))) or (payload.channel == "sms" and (not settings.auth_verify_sms_enabled or not channel_available("sms"))):
        raise HTTPException(400, "This verification channel is not enabled.")
    now = dt.datetime.now(dt.timezone.utc)
    record = (
        db.query(VerificationCode)
        .filter(VerificationCode.user_id == user.id, VerificationCode.channel == payload.channel)
        .filter(VerificationCode.consumed_at.is_(None))
        .order_by(VerificationCode.id.desc())
        .first()
    )
    if record is None or record.expires_at.replace(tzinfo=dt.timezone.utc) < now:
        raise HTTPException(400, "That verification code has expired. Create your account again.")
    digest = hashlib.sha256(payload.code.encode()).hexdigest()
    if not hmac.compare_digest(record.code_hash, digest):
        raise HTTPException(400, "That verification code is incorrect.")
    record.consumed_at = now
    # Consume any earlier outstanding codes for this channel as well.
    for old in db.query(VerificationCode).filter(
        VerificationCode.user_id == user.id,
        VerificationCode.channel == payload.channel,
        VerificationCode.consumed_at.is_(None),
    ).all():
        old.consumed_at = now
    if payload.channel == "email":
        user.email_verified = True
    else:
        user.phone_verified = True
    db.commit()
    if (settings.auth_verify_email_enabled and channel_available("email") and not user.email_verified) or (settings.auth_verify_sms_enabled and channel_available("sms") and not user.phone_verified):
        return {"verification_required": [name for name, verified in (("email", user.email_verified), ("sms", user.phone_verified)) if not verified], "user": user_to_dict(user)}
    return _issue_tokens(db, user, request)


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    """Exchange credentials for an access token and refresh session."""
    rate_key = ratelimit.key_for(request.client.host if request.client else "", payload.email)
    locked, retry_after = ratelimit.is_locked(rate_key)
    if locked:
        raise HTTPException(429, f"Too many failed attempts. Try again in {retry_after} seconds.")

    user = _find_user(db, payload.email)
    # Same message for unknown user and wrong password: no account enumeration.
    if user is None or not verify_password(payload.password, user.password_hash):
        ratelimit.record_failure(rate_key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(403, "This account has been deactivated.")
    if settings.auth_verify_email_enabled and channel_available("email") and not user.email_verified:
        raise HTTPException(403, "Verify your email before signing in.")
    if settings.auth_verify_sms_enabled and channel_available("sms") and not user.phone_verified:
        raise HTTPException(403, "Verify your phone before signing in.")
    ratelimit.record_success(rate_key)
    return _issue_tokens(db, user, request)


@router.post("/refresh")
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    """Exchange a refresh token for a new access token."""
    token_hash = hash_refresh_token(payload.refresh_token)
    session = db.query(AuthSession).filter(AuthSession.token_hash == token_hash).first()
    if session is None:
        # Sessions created before the HMAC upgrade were stored with plain
        # SHA-256; honour those once, then they re-hash on rotation below.
        legacy_hash = legacy_hash_refresh_token(payload.refresh_token)
        session = (
            db.query(AuthSession).filter(AuthSession.token_hash == legacy_hash).first()
        )
        if session is not None:
            session.token_hash = token_hash
            db.commit()

    if session is not None and session.revoked_at is not None:
        # Replay: this token was already rotated (or explicitly revoked).
        # Treat presentation of a rotated token as theft and kill the whole
        # family so the attacker cannot ride a newer sibling token.
        _revoke_family(db, session)
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    if not is_session_active(session):
        raise HTTPException(401, "Your session has expired. Please sign in again.")

    user = db.get(User, session.user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "Account is inactive or no longer exists.")

    access_token, expires_in = create_access_token(user.id, user.role, user.email)

    # Rotate the refresh token: the old one is single-use.
    session.revoked_at = dt.datetime.now(dt.timezone.utc)
    new_refresh = generate_refresh_token()
    db.add(
        AuthSession(
            user_id=user.id,
            token_hash=hash_refresh_token(new_refresh),
            family_id=session.family_id,
            expires_at=refresh_token_expiry(),
            user_agent=session.user_agent,
            ip_address=session.ip_address,
        )
    )
    db.commit()

    return {
        "access_token": access_token,
        "refresh_token": new_refresh,
        "token_type": "bearer",
        "expires_in": expires_in,
        "user": user_to_dict(user),
    }


@router.post("/logout")
def logout(payload: RefreshRequest, db: Session = Depends(get_db)):
    """Revoke a refresh session. Access tokens expire on their own."""
    token_hash = hash_refresh_token(payload.refresh_token)
    session = db.query(AuthSession).filter(AuthSession.token_hash == token_hash).first()
    if session and session.revoked_at is None:
        session.revoked_at = dt.datetime.now(dt.timezone.utc)
        db.commit()
    return {"revoked": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    """Return the signed-in account."""
    return user_to_dict(user)


@router.get("/sessions")
def list_sessions(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List the caller's active and revoked sign-in sessions."""
    rows = (
        db.query(AuthSession)
        .filter(AuthSession.user_id == user.id)
        .order_by(AuthSession.created_at.desc())
        .all()
    )
    now = dt.datetime.now(dt.timezone.utc)
    return [
        {
            "id": s.id,
            "user_agent": s.user_agent,
            "ip_address": s.ip_address,
            "created_at": s.created_at.isoformat() if s.created_at else None,
            "expires_at": s.expires_at.isoformat() if s.expires_at else None,
            "active": is_session_active(s),
        }
        for s in rows
    ]


@router.post("/sessions/{session_id}/revoke")
def revoke_session(
    session_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Revoke one of the caller's sessions."""
    session = db.get(AuthSession, session_id)
    if not session or session.user_id != user.id:
        raise HTTPException(404, "Session not found.")
    if session.revoked_at is None:
        session.revoked_at = dt.datetime.now(dt.timezone.utc)
        db.commit()
    return {"revoked": True, "id": session_id}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Change the signed-in account's password and revoke other sessions."""
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(400, "Your current password is incorrect.")

    errors = password_strength_errors(payload.new_password)
    if errors:
        raise HTTPException(400, " ".join(errors))

    user.password_hash = hash_password(payload.new_password)
    db.commit()

    # Revoke every existing session so other devices must sign in again.
    now = dt.datetime.now(dt.timezone.utc)
    for session in db.query(AuthSession).filter(
        AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)
    ):
        session.revoked_at = now
    db.commit()
    return {"changed": True}
