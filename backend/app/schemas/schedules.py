from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


class FreeSlotOut(BaseModel):
    start_time: str
    end_time: str
    duration_minutes: int


class ConflictPairOut(BaseModel):
    activity_id: str
    activity_title: str
    conflicting_with_id: str
    conflicting_with_title: str
    overlap_start: str
    overlap_end: str


class ScheduleActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    schedule_id: str
    user_id: str
    title: str
    description: Optional[str] = None
    category: Optional[str] = "General"
    start_time: str
    end_time: str
    duration_minutes: int
    is_recurring: bool
    recurrence_rule: Optional[str] = None
    priority: str
    status: str
    source: str
    source_id: Optional[str] = None
    color: Optional[str] = "#6366f1"
    created_at: datetime
    updated_at: datetime


class ScheduleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    schedule_date: date
    mode: str
    generated_by: str
    summary: Optional[str] = None
    total_planned_minutes: int
    created_at: datetime
    updated_at: datetime
    activities: List[ScheduleActivityOut] = Field(default_factory=list)
    free_slots: List[FreeSlotOut] = Field(default_factory=list)
    conflicts: List[ConflictPairOut] = Field(default_factory=list)
    has_conflicts: bool = False


class ScheduleRangeOut(BaseModel):
    start: date
    end: date
    schedules: List[ScheduleOut] = Field(default_factory=list)


class ScheduleGenerateRequest(BaseModel):
    target_date: date = Field(
        default_factory=date.today,
        validation_alias=AliasChoices("date", "schedule_date", "target_date"),
    )
    mode: Optional[Literal["weekday", "weekend", "vacation"]] = None
    force_regenerate: bool = False


class ScheduleActivityCreate(BaseModel):
    schedule_date: date = Field(
        default_factory=date.today,
        validation_alias=AliasChoices("schedule_date", "date"),
    )
    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    category: Optional[str] = Field(default="General", max_length=80)
    start_time: str = Field(min_length=4, max_length=10)
    end_time: Optional[str] = Field(default=None, max_length=10)
    duration_minutes: Optional[int] = Field(default=None, ge=5, le=1440)
    is_recurring: bool = False
    recurrence_rule: Optional[str] = Field(default=None, max_length=100)
    priority: Literal["high", "medium", "low"] = "medium"
    status: Literal["pending", "in_progress", "completed", "cancelled"] = "pending"
    source: Literal["ai", "manual", "task", "habit"] = "manual"
    source_id: Optional[str] = None
    color: Optional[str] = Field(default="#6366f1", max_length=30)
    allow_overlap: bool = False


class ScheduleActivityUpdate(BaseModel):
    schedule_date: Optional[date] = Field(
        default=None,
        validation_alias=AliasChoices("schedule_date", "date"),
    )
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    category: Optional[str] = Field(default=None, max_length=80)
    start_time: Optional[str] = Field(default=None, max_length=10)
    end_time: Optional[str] = Field(default=None, max_length=10)
    duration_minutes: Optional[int] = Field(default=None, ge=5, le=1440)
    is_recurring: Optional[bool] = None
    recurrence_rule: Optional[str] = Field(default=None, max_length=100)
    priority: Optional[Literal["high", "medium", "low"]] = None
    status: Optional[Literal["pending", "in_progress", "completed", "cancelled"]] = None
    color: Optional[str] = Field(default=None, max_length=30)
    allow_overlap: bool = False
