from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    role: str
    is_active: bool
    is_verified: bool
    onboarding_completed: bool
    created_at: datetime


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(default="", max_length=150)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class GoogleAuthRequest(BaseModel):
    credential: Optional[str] = None
    email: Optional[EmailStr] = None
    name: Optional[str] = None
    google_id: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
    auth_mode: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordResponse(BaseModel):
    message: str
    email_sent: bool = False
    dev_reset_token: Optional[str] = None
    reset_url: Optional[str] = None


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=8)
    new_password: str = Field(min_length=6, max_length=128)


class UserProfileBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    full_name: str
    age: Optional[int] = None
    occupation: Optional[str] = None
    wake_up_time: str
    sleep_time: str
    work_start_time: str
    work_end_time: str
    daily_free_time_minutes: int
    interests_json: List[str]
    fitness_goals: Optional[str] = None
    learning_goals: Optional[str] = None
    short_term_goals: Optional[str] = None
    long_term_goals: Optional[str] = None
    preferred_reminder_times_json: Dict[str, Any]
    avatar_url: Optional[str] = None
    updated_at: datetime


class UserPreferenceBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    theme: str
    browser_notifications: bool
    email_notifications: bool
    morning_summary_time: str
    evening_summary_time: str
    water_reminder_interval_min: int
    weekend_wake_time: str
    weekend_sleep_time: str
    vacation_mode: bool
    timezone: str
    updated_at: datetime


class MeResponse(BaseModel):
    user: UserOut
    profile: Optional[UserProfileBrief] = None
    preferences: Optional[UserPreferenceBrief] = None
