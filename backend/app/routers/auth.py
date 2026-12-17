import base64
import json
import smtplib
from datetime import timedelta
from email.message import EmailMessage
from typing import Any, Dict, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import (
    create_access_token,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    utcnow,
    verify_password,
)
from app.models.habit import HabitStreak
from app.models.user import PasswordResetToken, User, UserPreference, UserProfile
from app.schemas.auth import (
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    GoogleAuthRequest,
    LoginRequest,
    MeResponse,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserOut,
    UserPreferenceBrief,
    UserProfileBrief,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _ensure_user_records(db: Session, user: User, full_name: str = "") -> None:
    if not user.profile:
        db.add(UserProfile(user_id=user.id, full_name=full_name))
    if not user.preferences:
        db.add(UserPreference(user_id=user.id))
    global_streak = (
        db.query(HabitStreak)
        .filter(HabitStreak.user_id == user.id, HabitStreak.habit_id.is_(None))
        .first()
    )
    if not global_streak:
        db.add(HabitStreak(user_id=user.id, habit_id=None))


def _decode_jwt_payload_unverified(token: str) -> Optional[Dict[str, Any]]:
    parts = token.split(".")
    if len(parts) != 3:
        return None
    try:
        padded = parts[1] + "=" * (-len(parts[1]) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode("utf-8"))
        data = json.loads(decoded.decode("utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def _send_reset_email(to_email: str, reset_url: str) -> bool:
    if not settings.SMTP_HOST:
        return False
    msg = EmailMessage()
    msg["Subject"] = "Reset your HabitFlow AI password"
    msg["From"] = settings.SMTP_FROM_EMAIL
    msg["To"] = to_email
    msg.set_content(
        f"Hello,\n\nUse the following link to reset your HabitFlow AI password (valid for 1 hour):\n{reset_url}\n\nIf you did not request this, ignore this email."
    )
    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception:
        return False


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists.",
        )

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        role="user",
        is_active=True,
        is_verified=False,
        onboarding_completed=False,
    )
    db.add(user)
    db.flush()

    _ensure_user_records(db, user, full_name=payload.full_name.strip())
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.id, role=user.role)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
        )

    token = create_access_token(subject=user.id, role=user.role)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/google", response_model=TokenResponse)
def google_auth(payload: GoogleAuthRequest, db: Session = Depends(get_db)):
    auth_mode = "google_verified"
    email: Optional[str] = None
    google_id: Optional[str] = None
    full_name: str = ""
    avatar_url: Optional[str] = None

    if settings.GOOGLE_CLIENT_ID and payload.credential:
        try:
            resp = httpx.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": payload.credential},
                timeout=8.0,
            )
            if resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid Google ID token.",
                )
            info = resp.json()
            if info.get("aud") != settings.GOOGLE_CLIENT_ID:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Google token audience mismatch.",
                )
            email = (info.get("email") or "").strip().lower()
            google_id = info.get("sub")
            full_name = info.get("name") or ""
            avatar_url = info.get("picture")
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Unable to verify Google token: {exc}",
            )
    else:
        auth_mode = "local_dev_google"
        if payload.credential:
            decoded = _decode_jwt_payload_unverified(payload.credential)
            if decoded and decoded.get("email"):
                email = str(decoded["email"]).strip().lower()
                google_id = str(decoded.get("sub") or payload.google_id or "")
                full_name = str(decoded.get("name") or payload.name or "")
                avatar_url = decoded.get("picture")
            else:
                try:
                    raw = json.loads(payload.credential)
                    if isinstance(raw, dict) and raw.get("email"):
                        email = str(raw["email"]).strip().lower()
                        google_id = str(raw.get("sub") or raw.get("google_id") or "")
                        full_name = str(raw.get("name") or payload.name or "")
                except Exception:
                    pass

        if not email and payload.email:
            email = str(payload.email).strip().lower()
            google_id = payload.google_id or f"dev-google-{email}"
            full_name = payload.name or email.split("@")[0].replace(".", " ").title()

    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google authentication requires a valid Google credential or email in local mode.",
        )

    user = db.query(User).filter(User.email == email).first()
    if not user and google_id:
        user = db.query(User).filter(User.google_id == google_id).first()

    if not user:
        user = User(
            email=email,
            google_id=google_id or f"google-{email}",
            role="user",
            is_active=True,
            is_verified=True,
            onboarding_completed=False,
        )
        db.add(user)
        db.flush()
        _ensure_user_records(db, user, full_name=full_name)
    else:
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is deactivated.",
            )
        if google_id and not user.google_id:
            user.google_id = google_id
        user.is_verified = True
        _ensure_user_records(db, user, full_name=full_name)

    if avatar_url and user.profile and not user.profile.avatar_url:
        user.profile.avatar_url = avatar_url
    if full_name and user.profile and not user.profile.full_name:
        user.profile.full_name = full_name

    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.id, role=user.role)
    return TokenResponse(
        access_token=token,
        user=UserOut.model_validate(user),
        auth_mode=auth_mode,
    )


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    message = "If an account exists for that email, a password reset link has been prepared."
    if not user:
        return ForgotPasswordResponse(message=message, email_sent=False)

    raw_token = generate_reset_token()
    token_row = PasswordResetToken(
        user_id=user.id,
        token_hash=hash_reset_token(raw_token),
        expires_at=utcnow() + timedelta(hours=1),
    )
    db.add(token_row)
    db.commit()

    reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={raw_token}"
    sent = _send_reset_email(user.email, reset_url)

    return ForgotPasswordResponse(
        message=message,
        email_sent=sent,
        dev_reset_token=None if settings.SMTP_HOST else raw_token,
        reset_url=None if settings.SMTP_HOST else reset_url,
    )


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hash_reset_token(payload.token)
    row = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
        )
        .first()
    )
    now = utcnow()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or already used password reset token.",
        )

    expires_at = row.expires_at
    if expires_at.tzinfo is None:
        from datetime import timezone
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset token has expired.",
        )

    user = db.query(User).filter(User.id == row.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    user.password_hash = hash_password(payload.new_password)
    row.used_at = now
    db.commit()
    return {"message": "Password reset successfully."}


@router.post("/logout")
def logout():
    return {"message": "Logged out successfully."}


@router.get("/me", response_model=MeResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _ensure_user_records(db, current_user)
    db.commit()
    db.refresh(current_user)
    return MeResponse(
        user=UserOut.model_validate(current_user),
        profile=UserProfileBrief.model_validate(current_user.profile) if current_user.profile else None,
        preferences=(
            UserPreferenceBrief.model_validate(current_user.preferences)
            if current_user.preferences
            else None
        ),
    )
