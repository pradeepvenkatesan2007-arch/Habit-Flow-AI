from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    category: Optional[str] = Field(default="General", max_length=80)
    priority: Literal["high", "medium", "low"] = "medium"
    deadline: Optional[datetime] = None
    scheduled_date: Optional[date] = None
    start_time: Optional[str] = Field(default=None, max_length=10)
    end_time: Optional[str] = Field(default=None, max_length=10)
    estimated_minutes: int = Field(default=30, ge=5, le=720)


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    category: Optional[str] = Field(default=None, max_length=80)
    priority: Optional[Literal["high", "medium", "low"]] = None
    deadline: Optional[datetime] = None
    scheduled_date: Optional[date] = None
    start_time: Optional[str] = Field(default=None, max_length=10)
    end_time: Optional[str] = Field(default=None, max_length=10)
    estimated_minutes: Optional[int] = Field(default=None, ge=5, le=720)
    status: Optional[Literal["pending", "completed", "rescheduled"]] = None


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    description: Optional[str] = None
    category: Optional[str] = "General"
    priority: str
    deadline: Optional[datetime] = None
    scheduled_date: Optional[date] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    estimated_minutes: int
    status: str
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class TaskRescheduleApplyRequest(BaseModel):
    target_date: date = Field(
        default_factory=date.today,
        validation_alias=AliasChoices("date", "scheduled_date", "target_date"),
    )
    start_time: str = Field(min_length=4, max_length=10)
    end_time: Optional[str] = Field(default=None, max_length=10)
    add_to_schedule: bool = True
    allow_overlap: bool = False


class RescheduleSuggestionOut(BaseModel):
    task: TaskOut
    suggested_date: date
    start_time: str
    end_time: str
    duration_minutes: int
    reason: str
