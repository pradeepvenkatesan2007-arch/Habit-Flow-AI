from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


class UserProfileOut(BaseModel):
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


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=150)
    age: Optional[int] = Field(default=None, ge=5, le=120)
    occupation: Optional[str] = Field(default=None, max_length=100)
    wake_up_time: Optional[str] = Field(default=None, max_length=10)
    sleep_time: Optional[str] = Field(default=None, max_length=10)
    work_start_time: Optional[str] = Field(default=None, max_length=10)
    work_end_time: Optional[str] = Field(default=None, max_length=10)
    daily_free_time_minutes: Optional[int] = Field(default=None, ge=0, le=1440)
    interests_json: Optional[List[str]] = Field(
        default=None,
        validation_alias=AliasChoices("interests_json", "interests"),
    )
    fitness_goals: Optional[str] = None
    learning_goals: Optional[str] = None
    short_term_goals: Optional[str] = None
    long_term_goals: Optional[str] = None
    preferred_reminder_times_json: Optional[Dict[str, Any]] = Field(
        default=None,
        validation_alias=AliasChoices("preferred_reminder_times_json", "preferred_reminder_times"),
    )
    avatar_url: Optional[str] = None


class UserPreferenceOut(BaseModel):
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


class UserPreferenceUpdate(BaseModel):
    theme: Optional[Literal["light", "dark"]] = None
    browser_notifications: Optional[bool] = None
    email_notifications: Optional[bool] = None
    morning_summary_time: Optional[str] = Field(default=None, max_length=10)
    evening_summary_time: Optional[str] = Field(default=None, max_length=10)
    water_reminder_interval_min: Optional[int] = Field(default=None, ge=0, le=720)
    weekend_wake_time: Optional[str] = Field(default=None, max_length=10)
    weekend_sleep_time: Optional[str] = Field(default=None, max_length=10)
    vacation_mode: Optional[bool] = None
    timezone: Optional[str] = Field(default=None, max_length=64)


class OnboardingRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=150)
    age: Optional[int] = Field(default=None, ge=5, le=120)
    occupation: str = Field(default="Employee", max_length=100)
    wake_up_time: str = Field(default="07:00", max_length=10)
    sleep_time: str = Field(default="23:00", max_length=10)
    work_start_time: str = Field(default="09:00", max_length=10)
    work_end_time: str = Field(default="17:00", max_length=10)
    daily_free_time_minutes: int = Field(default=120, ge=0, le=1440)
    interests_json: List[str] = Field(
        default_factory=list,
        validation_alias=AliasChoices("interests_json", "interests"),
    )
    fitness_goals: Optional[str] = None
    learning_goals: Optional[str] = None
    short_term_goals: Optional[str] = None
    long_term_goals: Optional[str] = None
    preferred_reminder_times_json: Dict[str, Any] = Field(
        default_factory=dict,
        validation_alias=AliasChoices("preferred_reminder_times_json", "preferred_reminder_times"),
    )

    # Preference overrides accepted during onboarding Step 4
    theme: Literal["light", "dark"] = "light"
    browser_notifications: bool = True
    email_notifications: bool = False
    morning_summary_time: str = Field(default="07:30", max_length=10)
    evening_summary_time: str = Field(default="21:00", max_length=10)
    water_reminder_interval_min: int = Field(default=90, ge=0, le=720)
    weekend_wake_time: str = Field(default="08:30", max_length=10)
    weekend_sleep_time: str = Field(default="23:30", max_length=10)
    timezone: str = Field(default="UTC", max_length=64)
