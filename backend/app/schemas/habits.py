from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


class HabitCategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    icon: str
    color: str
    description: Optional[str] = None
    is_default: bool


class HabitCreate(BaseModel):
    category_id: Optional[str] = None
    name: str = Field(min_length=1, max_length=150)
    description: Optional[str] = None
    start_date: date = Field(default_factory=date.today)
    target_frequency: int = Field(default=1, ge=1, le=20)
    frequency_type: Literal["daily", "weekly", "custom"] = "daily"
    custom_days_json: List[int] = Field(
        default_factory=list,
        validation_alias=AliasChoices("custom_days_json", "custom_days"),
    )
    preferred_time: Optional[str] = Field(default=None, max_length=10)
    duration_minutes: int = Field(default=30, ge=5, le=480)
    reminder_enabled: bool = True
    reminder_time: Optional[str] = Field(default=None, max_length=10)
    is_active: bool = True


class HabitUpdate(BaseModel):
    category_id: Optional[str] = None
    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    description: Optional[str] = None
    start_date: Optional[date] = None
    target_frequency: Optional[int] = Field(default=None, ge=1, le=20)
    frequency_type: Optional[Literal["daily", "weekly", "custom"]] = None
    custom_days_json: Optional[List[int]] = Field(
        default=None,
        validation_alias=AliasChoices("custom_days_json", "custom_days"),
    )
    preferred_time: Optional[str] = Field(default=None, max_length=10)
    duration_minutes: Optional[int] = Field(default=None, ge=5, le=480)
    reminder_enabled: Optional[bool] = None
    reminder_time: Optional[str] = Field(default=None, max_length=10)
    is_active: Optional[bool] = None


class HabitOut(BaseModel):
    id: str
    user_id: str
    category_id: Optional[str] = None
    category: Optional[HabitCategoryOut] = None
    name: str
    description: Optional[str] = None
    start_date: date
    target_frequency: int
    frequency_type: str
    custom_days_json: List[int]
    preferred_time: Optional[str] = None
    duration_minutes: int
    reminder_enabled: bool
    reminder_time: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    completed_today: bool = False
    today_status: Optional[str] = None
    current_streak: int = 0
    longest_streak: int = 0
    total_completions: int = 0


class HabitCompleteRequest(BaseModel):
    completed_date: date = Field(
        default_factory=date.today,
        validation_alias=AliasChoices("date", "completed_date"),
    )
    status: Literal["completed", "skipped", "missed"] = "completed"
    duration_actual_minutes: Optional[int] = Field(default=None, ge=1, le=720)
    notes: Optional[str] = None


class HabitCompletionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    habit_id: str
    user_id: str
    completed_date: date
    status: str
    duration_actual_minutes: Optional[int] = None
    notes: Optional[str] = None
    completed_at: datetime


class GamificationOut(BaseModel):
    current_streak: int
    longest_streak: int
    total_completions: int
    weekly_streak: int
    monthly_streak: int
    weekly_completions: int
    monthly_completions: int
    xp_points: int
    level: int
    xp_to_next_level: int
    xp_progress_in_level: int
    level_progress_percent: int
    productivity_score: int
    unlocked_badges: List[Dict[str, Any]]
    locked_badges: List[Dict[str, Any]]
    achievements: List[Dict[str, Any]]
