import importlib
import time
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.ai import AIUsageLog
from app.models.habit import Habit, HabitCategory, HabitStreak
from app.models.notification import Notification, Reminder
from app.models.schedule import DailySchedule, ScheduleActivity
from app.models.user import User, UserPreference, UserProfile


def _parse_hhmm(value: Optional[str], fallback_minutes: int) -> int:
    if not value or ":" not in value:
        return fallback_minutes
    try:
        h, m = value.strip().split(":", 1)
        total = int(h) * 60 + int(m)
        if 0 <= total < 24 * 60:
            return total
    except ValueError:
        pass
    return fallback_minutes


def _format_hhmm(minutes: int) -> str:
    minutes = max(0, min(minutes, 23 * 60 + 59))
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def _serialize_schedule(schedule: DailySchedule) -> Dict[str, Any]:
    return {
        "id": schedule.id,
        "user_id": schedule.user_id,
        "schedule_date": schedule.schedule_date.isoformat(),
        "mode": schedule.mode,
        "generated_by": schedule.generated_by,
        "summary": schedule.summary,
        "total_planned_minutes": schedule.total_planned_minutes,
        "activities": [
            {
                "id": act.id,
                "schedule_id": act.schedule_id,
                "title": act.title,
                "description": act.description,
                "category": act.category,
                "start_time": act.start_time,
                "end_time": act.end_time,
                "duration_minutes": act.duration_minutes,
                "priority": act.priority,
                "status": act.status,
                "source": act.source,
                "source_id": act.source_id,
                "color": act.color,
            }
            for act in schedule.activities
        ],
    }


def _serialize_habit(habit: Habit) -> Dict[str, Any]:
    return {
        "id": habit.id,
        "user_id": habit.user_id,
        "category_id": habit.category_id,
        "name": habit.name,
        "description": habit.description,
        "start_date": habit.start_date.isoformat(),
        "target_frequency": habit.target_frequency,
        "frequency_type": habit.frequency_type,
        "preferred_time": habit.preferred_time,
        "duration_minutes": habit.duration_minutes,
        "reminder_enabled": habit.reminder_enabled,
        "reminder_time": habit.reminder_time,
        "is_active": habit.is_active,
    }


def _seed_starter_habits(
    db: Session,
    user: User,
    profile: UserProfile,
) -> List[Habit]:
    existing_habits = db.query(Habit).filter(Habit.user_id == user.id).all()
    if existing_habits:
        return existing_habits

    categories = {c.slug: c for c in db.query(HabitCategory).all()}
    wake_min = _parse_hhmm(profile.wake_up_time, 7 * 60)
    work_end_min = _parse_hhmm(profile.work_end_time, 17 * 60)
    sleep_min = _parse_hhmm(profile.sleep_time, 23 * 60)

    interests_lower = " ".join(profile.interests_json or []).lower()

    starter_specs: List[Dict[str, Any]] = [
        {
            "name": "Morning Hydration & Intention",
            "slug": "daily-lifestyle",
            "description": "Drink a full glass of water and review your top 3 priorities.",
            "preferred_time": _format_hhmm(wake_min + 10),
            "duration_minutes": 15,
        },
        {
            "name": (
                "Fitness & Movement"
                if (profile.fitness_goals or "fitness" in interests_lower or "health" in interests_lower)
                else "Mindful Walk & Stretch"
            ),
            "slug": "health-and-fitness",
            "description": profile.fitness_goals or "30 minutes of energized movement to boost focus and stamina.",
            "preferred_time": _format_hhmm(max(wake_min + 30, min(work_end_min + 20, sleep_min - 180))),
            "duration_minutes": 30,
        },
        {
            "name": (
                "Focused Skill Learning"
                if (profile.learning_goals or "learn" in interests_lower or "coding" in interests_lower or "reading" in interests_lower)
                else "Daily Reading & Growth"
            ),
            "slug": "education-and-learning",
            "description": profile.learning_goals or "Dedicated distraction-free study or reading session.",
            "preferred_time": _format_hhmm(min(work_end_min + 65, sleep_min - 120)),
            "duration_minutes": 30,
        },
        {
            "name": "Evening Reflection & Reset",
            "slug": "mental-wellness",
            "description": "Log gratitude, review completed habits, and prepare tomorrow's plan.",
            "preferred_time": _format_hhmm(max(wake_min + 60, sleep_min - 45)),
            "duration_minutes": 15,
        },
    ]

    created_habits: List[Habit] = []
    for spec in starter_specs:
        cat = categories.get(spec["slug"])
        habit = Habit(
            user_id=user.id,
            category_id=cat.id if cat else None,
            name=spec["name"],
            description=spec["description"],
            start_date=date.today(),
            target_frequency=1,
            frequency_type="daily",
            custom_days_json=[],
            preferred_time=spec["preferred_time"],
            duration_minutes=spec["duration_minutes"],
            reminder_enabled=True,
            reminder_time=spec["preferred_time"],
            is_active=True,
        )
        db.add(habit)
        db.flush()
        db.add(
            HabitStreak(
                user_id=user.id,
                habit_id=habit.id,
                current_streak=0,
                longest_streak=0,
                total_completions=0,
                xp_points=0,
                level=1,
            )
        )
        created_habits.append(habit)

    # Ensure global streak row exists
    global_streak = (
        db.query(HabitStreak)
        .filter(HabitStreak.user_id == user.id, HabitStreak.habit_id.is_(None))
        .first()
    )
    if not global_streak:
        db.add(HabitStreak(user_id=user.id, habit_id=None))

    return created_habits


def _seed_starter_reminders(
    db: Session,
    user: User,
    preferences: UserPreference,
    habits: List[Habit],
) -> None:
    existing = db.query(Reminder).filter(Reminder.user_id == user.id).count()
    if existing > 0:
        return

    channel = "both" if (preferences.browser_notifications and preferences.email_notifications) else (
        "email" if preferences.email_notifications else "browser"
    )

    db.add(
        Reminder(
            user_id=user.id,
            title="Morning Routine & Daily Briefing",
            message="Your personalized HabitFlow schedule is ready. Start strong!",
            reminder_type="morning_summary",
            trigger_time=preferences.morning_summary_time,
            channel=channel,
            is_enabled=True,
        )
    )
    db.add(
        Reminder(
            user_id=user.id,
            title="Evening Reflection & Streak Check",
            message="Wrap up your day, log your journal, and protect your streak.",
            reminder_type="evening_summary",
            trigger_time=preferences.evening_summary_time,
            channel=channel,
            is_enabled=True,
        )
    )
    if preferences.water_reminder_interval_min > 0:
        db.add(
            Reminder(
                user_id=user.id,
                title="Hydration Check-In",
                message="Take a quick sip of water and stretch your shoulders.",
                reminder_type="water",
                trigger_time="11:00",
                channel="browser",
                is_enabled=True,
            )
        )
    for habit in habits[:2]:
        if habit.reminder_enabled and habit.reminder_time:
            db.add(
                Reminder(
                    user_id=user.id,
                    title=f"Habit Reminder: {habit.name}",
                    message=habit.description or f"Time for {habit.name}",
                    reminder_type="habit",
                    trigger_time=habit.reminder_time,
                    channel=channel,
                    is_enabled=True,
                    related_type="habit",
                    related_id=habit.id,
                )
            )


def _generate_default_schedule(
    db: Session,
    user: User,
    profile: UserProfile,
    preferences: UserPreference,
    habits: List[Habit],
) -> DailySchedule:
    today = date.today()
    existing = (
        db.query(DailySchedule)
        .filter(DailySchedule.user_id == user.id, DailySchedule.schedule_date == today)
        .first()
    )
    if existing:
        return existing

    is_weekend = today.weekday() >= 5
    mode = "vacation" if preferences.vacation_mode else ("weekend" if is_weekend else "weekday")

    wake_str = preferences.weekend_wake_time if is_weekend else profile.wake_up_time
    sleep_str = preferences.weekend_sleep_time if is_weekend else profile.sleep_time
    wake_min = _parse_hhmm(wake_str, 7 * 60)
    sleep_min = _parse_hhmm(sleep_str, 23 * 60)
    if sleep_min <= wake_min + 120:
        sleep_min = 23 * 60

    work_start = _parse_hhmm(profile.work_start_time, 9 * 60)
    work_end = _parse_hhmm(profile.work_end_time, 17 * 60)

    blocks: List[Tuple[int, int, str, str, str, str, str, Optional[str]]] = []
    # (start_min, end_min, title, desc, category, priority, source, color)

    blocks.append((
        wake_min,
        min(wake_min + 30, sleep_min - 30),
        "Morning Routine & Hydration",
        "Wake up, hydrate, and review today's personalized HabitFlow plan.",
        "Daily Lifestyle",
        "high",
        "ai",
        "#f97316",
    ))

    if mode == "weekday" and work_end > work_start and work_start >= wake_min + 30:
        # Optional pre-work focus/fitness if space allows
        if work_start - (wake_min + 35) >= 35:
            blocks.append((
                wake_min + 35,
                wake_min + 65,
                habits[1].name if len(habits) > 1 else "Morning Movement",
                "Energize your body before work hours begin.",
                "Health and Fitness",
                "medium",
                "habit",
                "#10b981",
            ))

        # Split work into morning deep work, lunch, afternoon block
        mid_work = work_start + (work_end - work_start) // 2
        if work_end - work_start >= 240:
            lunch_start = max(work_start + 90, min(mid_work, work_end - 90))
            blocks.append((
                work_start,
                lunch_start,
                f"{profile.occupation or 'Core'} Deep Focus Block",
                "High-leverage work session while energy is peak.",
                "Career Development",
                "high",
                "ai",
                "#6366f1",
            ))
            blocks.append((
                lunch_start,
                lunch_start + 45,
                "Mindful Lunch & Recharge",
                "Step away from screens, nourish, and reset.",
                "Daily Lifestyle",
                "medium",
                "ai",
                "#14b8a6",
            ))
            blocks.append((
                lunch_start + 45,
                work_end,
                f"{profile.occupation or 'Core'} Collaboration & Execution",
                "Complete meetings, reviews, and afternoon deliverables.",
                "Productivity",
                "high",
                "ai",
                "#f59e0b",
            ))
        else:
            blocks.append((
                work_start,
                work_end,
                f"{profile.occupation or 'Core'} Focus Session",
                "Dedicated work / study block.",
                "Career Development",
                "high",
                "ai",
                "#6366f1",
            ))

        cursor = work_end + 15
    else:
        cursor = wake_min + 45

    # Evening habit slots without overlap
    if cursor + 45 <= sleep_min - 60 and len(habits) > 2:
        blocks.append((
            cursor,
            cursor + 45,
            habits[2].name,
            habits[2].description or "Skill growth and learning block.",
            "Education and Learning",
            "medium",
            "habit",
            "#3b82f6",
        ))
        cursor += 60

    if cursor + 45 <= sleep_min - 45:
        blocks.append((
            cursor,
            cursor + 45,
            "Personal Time & Interests",
            "Recharge with hobbies: " + (", ".join(profile.interests_json[:3]) if profile.interests_json else "unplug and enjoy."),
            "Personal Development",
            "low",
            "ai",
            "#ec4899",
        ))

    wind_down_start = max(cursor + 50, sleep_min - 45)
    if wind_down_start < sleep_min:
        blocks.append((
            wind_down_start,
            sleep_min,
            "Evening Reflection & Wind-Down",
            "Journal wins, check habit streaks, and prepare for restful sleep.",
            "Mental Wellness",
            "medium",
            "habit",
            "#8b5cf6",
        ))

    # Sort and de-overlap defensively
    blocks.sort(key=lambda b: b[0])
    clean_blocks = []
    last_end = 0
    for start_m, end_m, title, desc, cat, prio, src, color in blocks:
        s = max(start_m, last_end)
        if end_m - s < 10:
            continue
        clean_blocks.append((s, end_m, title, desc, cat, prio, src, color))
        last_end = end_m

    total_minutes = sum(b[1] - b[0] for b in clean_blocks)
    schedule = DailySchedule(
        user_id=user.id,
        schedule_date=today,
        mode=mode,
        generated_by="ai",
        summary=f"Personalized {mode} schedule tailored for {profile.full_name or user.email}.",
        total_planned_minutes=total_minutes,
    )
    db.add(schedule)
    db.flush()

    for s, e, title, desc, cat, prio, src, color in clean_blocks:
        db.add(
            ScheduleActivity(
                schedule_id=schedule.id,
                user_id=user.id,
                title=title,
                description=desc,
                category=cat,
                start_time=_format_hhmm(s),
                end_time=_format_hhmm(e),
                duration_minutes=e - s,
                priority=prio,
                status="pending",
                source=src,
                color=color or "#6366f1",
            )
        )

    return schedule


def run_onboarding_ai_setup(
    db: Session,
    user: User,
    profile: UserProfile,
    preferences: UserPreference,
) -> Dict[str, Any]:
    """
    Hook invoked after saving onboarding profile & preferences.
    Delegates to `app.services.ai_schedule` if provided by `backend-features`,
    otherwise executes the built-in personalized starter setup.
    """
    start_ts = time.perf_counter()

    # Check if backend-features has supplied an advanced ai_schedule service
    try:
        ai_mod = importlib.import_module("app.services.ai_schedule")
        if hasattr(ai_mod, "generate_onboarding_bundle"):
            result = ai_mod.generate_onboarding_bundle(db, user, profile, preferences)
            return result
    except ImportError:
        ai_mod = None

    habits = _seed_starter_habits(db, user, profile)
    _seed_starter_reminders(db, user, preferences, habits)

    schedule: Optional[DailySchedule] = None
    if ai_mod is not None and hasattr(ai_mod, "generate_daily_schedule"):
        try:
            schedule = ai_mod.generate_daily_schedule(db, user, date.today())
        except Exception:
            schedule = None

    if schedule is None:
        schedule = _generate_default_schedule(db, user, profile, preferences, habits)

    # Create welcome notification if none yet
    if db.query(Notification).filter(Notification.user_id == user.id).count() == 0:
        db.add(
            Notification(
                user_id=user.id,
                title="Welcome to HabitFlow AI!",
                message=f"Hi {profile.full_name or 'there'}! Your personalized schedule and {len(habits)} starter habits are ready.",
                notification_type="onboarding",
                action_url="/schedule",
            )
        )

    elapsed_ms = int((time.perf_counter() - start_ts) * 1000)
    db.add(
        AIUsageLog(
            user_id=user.id,
            feature="onboarding_schedule",
            provider="rule_engine",
            model="habitflow-planner-v1",
            tokens_used=0,
            latency_ms=elapsed_ms,
            success=True,
        )
    )
    db.commit()
    db.refresh(schedule)

    return {
        "schedule": _serialize_schedule(schedule),
        "habits": [_serialize_habit(h) for h in habits],
    }
