from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class GoalCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    term: Literal["short_term", "long_term"] = "short_term"
    category: Optional[str] = Field(default="Personal Development", max_length=80)
    target_date: Optional[date] = None
    progress_percent: int = Field(default=0, ge=0, le=100)
    status: Literal["active", "completed", "paused"] = "active"
    milestones_json: List[Dict[str, Any]] = Field(default_factory=list)


class GoalUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    term: Optional[Literal["short_term", "long_term"]] = None
    category: Optional[str] = Field(default=None, max_length=80)
    target_date: Optional[date] = None
    progress_percent: Optional[int] = Field(default=None, ge=0, le=100)
    status: Optional[Literal["active", "completed", "paused"]] = None
    milestones_json: Optional[List[Dict[str, Any]]] = None


class GoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    description: Optional[str] = None
    term: str
    category: Optional[str] = None
    target_date: Optional[date] = None
    progress_percent: int
    status: str
    milestones_json: List[Dict[str, Any]]
    created_at: datetime
    updated_at: datetime


class DailyJournalUpsert(BaseModel):
    journal_date: date = Field(default_factory=date.today)
    mood_score: Optional[int] = Field(default=None, ge=1, le=10)
    energy_score: Optional[int] = Field(default=None, ge=1, le=10)
    gratitude: Optional[str] = None
    reflection: Optional[str] = None
    wins: Optional[str] = None
    challenges: Optional[str] = None


class DailyJournalUpdate(BaseModel):
    mood_score: Optional[int] = Field(default=None, ge=1, le=10)
    energy_score: Optional[int] = Field(default=None, ge=1, le=10)
    gratitude: Optional[str] = None
    reflection: Optional[str] = None
    wins: Optional[str] = None
    challenges: Optional[str] = None


class DailyJournalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    journal_date: date
    mood_score: Optional[int] = None
    energy_score: Optional[int] = None
    gratitude: Optional[str] = None
    reflection: Optional[str] = None
    wins: Optional[str] = None
    challenges: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class FocusSessionCreate(BaseModel):
    title: str = Field(default="Focus Session", min_length=1, max_length=200)
    duration_minutes: int = Field(default=25, ge=1, le=480)
    session_type: Literal["pomodoro", "deep_work", "break"] = "pomodoro"
    related_task_id: Optional[str] = None
    related_habit_id: Optional[str] = None
    status: Literal["completed", "interrupted"] = "completed"
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None


class FocusSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    duration_minutes: int
    session_type: str
    related_task_id: Optional[str] = None
    related_habit_id: Optional[str] = None
    status: str
    started_at: datetime
    ended_at: Optional[datetime] = None
