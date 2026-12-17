from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    message: str
    notification_type: str
    is_read: bool
    action_url: Optional[str] = None
    created_at: datetime


class ReminderCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    message: Optional[str] = None
    reminder_type: str = Field(default="custom", max_length=50)
    trigger_time: str = Field(min_length=4, max_length=10)
    days_of_week_json: List[int] = Field(default_factory=lambda: [0, 1, 2, 3, 4, 5, 6])
    channel: Literal["browser", "email", "both"] = "browser"
    is_enabled: bool = True
    related_type: Optional[str] = None
    related_id: Optional[str] = None


class ReminderUpdate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=200)
    message: Optional[str] = None
    reminder_type: Optional[str] = Field(default=None, max_length=50)
    trigger_time: Optional[str] = Field(default=None, max_length=10)
    days_of_week_json: Optional[List[int]] = None
    channel: Optional[Literal["browser", "email", "both"]] = None
    is_enabled: Optional[bool] = None


class ReminderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    message: Optional[str] = None
    reminder_type: str
    trigger_time: str
    days_of_week_json: List[int]
    channel: str
    is_enabled: bool
    related_type: Optional[str] = None
    related_id: Optional[str] = None
    created_at: datetime


class DispatchDueRequest(BaseModel):
    current_time: Optional[str] = None
    force: bool = False
