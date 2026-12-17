import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    google_id: Mapped[Optional[str]] = mapped_column(String(255), unique=True, index=True, nullable=True)
    role: Mapped[str] = mapped_column(String(20), default="user", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    profile: Mapped[Optional["UserProfile"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    preferences: Mapped[Optional["UserPreference"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    habits: Mapped[List["Habit"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    daily_schedules: Mapped[List["DailySchedule"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    tasks: Mapped[List["Task"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    goals: Mapped[List["Goal"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    reminders: Mapped[List["Reminder"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    notifications: Mapped[List["Notification"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    habit_streaks: Mapped[List["HabitStreak"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    achievements: Mapped[List["Achievement"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    daily_journals: Mapped[List["DailyJournal"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    productivity_reports: Mapped[List["ProductivityReport"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    ai_recommendations: Mapped[List["AIRecommendation"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    focus_sessions: Mapped[List["FocusSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    reset_tokens: Mapped[List["PasswordResetToken"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    full_name: Mapped[str] = mapped_column(String(150), default="", nullable=False)
    age: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    occupation: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    wake_up_time: Mapped[str] = mapped_column(String(10), default="07:00", nullable=False)
    sleep_time: Mapped[str] = mapped_column(String(10), default="23:00", nullable=False)
    work_start_time: Mapped[str] = mapped_column(String(10), default="09:00", nullable=False)
    work_end_time: Mapped[str] = mapped_column(String(10), default="17:00", nullable=False)
    daily_free_time_minutes: Mapped[int] = mapped_column(Integer, default=120, nullable=False)
    interests_json: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    fitness_goals: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    learning_goals: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    short_term_goals: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    long_term_goals: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    preferred_reminder_times_json: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    avatar_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="profile")


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    theme: Mapped[str] = mapped_column(String(10), default="light", nullable=False)
    browser_notifications: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    email_notifications: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    morning_summary_time: Mapped[str] = mapped_column(String(10), default="07:30", nullable=False)
    evening_summary_time: Mapped[str] = mapped_column(String(10), default="21:00", nullable=False)
    water_reminder_interval_min: Mapped[int] = mapped_column(Integer, default=90, nullable=False)
    weekend_wake_time: Mapped[str] = mapped_column(String(10), default="08:30", nullable=False)
    weekend_sleep_time: Mapped[str] = mapped_column(String(10), default="23:30", nullable=False)
    vacation_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    timezone: Mapped[str] = mapped_column(String(64), default="UTC", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="preferences")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user: Mapped["User"] = relationship(back_populates="reset_tokens")
