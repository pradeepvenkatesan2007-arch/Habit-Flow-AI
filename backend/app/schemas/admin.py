from datetime import datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    icon: str
    color: str
    description: Optional[str] = None
    is_default: bool


class CategoryCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    slug: Optional[str] = Field(default=None, max_length=100)
    icon: str = Field(default="sparkles", max_length=50)
    color: str = Field(default="#6366f1", max_length=30)
    description: Optional[str] = None


class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    icon: Optional[str] = Field(default=None, max_length=50)
    color: Optional[str] = Field(default=None, max_length=30)
    description: Optional[str] = None


class IssueCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5)
    category: str = Field(default="bug", max_length=50)
    severity: Literal["low", "medium", "high", "critical"] = "medium"


class IssueUpdate(BaseModel):
    status: Optional[Literal["open", "in_progress", "resolved", "closed"]] = None
    severity: Optional[Literal["low", "medium", "high", "critical"]] = None
    admin_notes: Optional[str] = None


class IssueOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: Optional[str] = None
    title: str
    description: str
    category: str
    severity: str
    status: str
    admin_notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class AnnouncementCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=2)
    level: Literal["info", "success", "warning"] = "info"
    is_active: bool = True
    expires_at: Optional[datetime] = None


class AnnouncementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_by: Optional[str] = None
    title: str
    message: str
    level: str
    is_active: bool
    created_at: datetime
    expires_at: Optional[datetime] = None


class AdminAIUsageSummary(BaseModel):
    total_calls: int
    successful_calls: int
    total_tokens: int
    avg_latency_ms: float
    by_feature: Dict[str, int]
    by_provider: Dict[str, int]


class AdminStatsOut(BaseModel):
    system_health: str
    database_status: str
    total_users: int
    active_users: int
    onboarded_users: int
    total_habits_created: int
    total_habit_completions: int
    total_tasks_created: int
    open_issues_count: int
    active_announcements_count: int
    ai_usage: AdminAIUsageSummary
    privacy_notice: str = "Aggregated telemetry only; private user schedules and journals are strictly excluded."
