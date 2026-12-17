"""SQLAlchemy 2.0 ORM models for all HabitFlow AI tables."""

from app.models.admin import PlatformAnnouncement, ReportedIssue
from app.models.ai import AIRecommendation, AIUsageLog, ProductivityReport
from app.models.habit import Achievement, Habit, HabitCategory, HabitCompletion, HabitStreak
from app.models.notification import Notification, Reminder
from app.models.schedule import DailySchedule, ScheduleActivity, Task
from app.models.user import PasswordResetToken, User, UserPreference, UserProfile
from app.models.wellness import DailyJournal, FocusSession, Goal

__all__ = [
    "User",
    "UserProfile",
    "UserPreference",
    "PasswordResetToken",
    "HabitCategory",
    "Habit",
    "HabitCompletion",
    "HabitStreak",
    "Achievement",
    "DailySchedule",
    "ScheduleActivity",
    "Task",
    "Goal",
    "DailyJournal",
    "FocusSession",
    "Reminder",
    "Notification",
    "ProductivityReport",
    "AIRecommendation",
    "AIUsageLog",
    "ReportedIssue",
    "PlatformAnnouncement",
]
