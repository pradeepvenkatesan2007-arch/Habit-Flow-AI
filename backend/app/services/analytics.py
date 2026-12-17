import time
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models.ai import AIUsageLog, ProductivityReport
from app.models.habit import Achievement, Habit, HabitCompletion, HabitStreak
from app.models.notification import Reminder
from app.models.schedule import DailySchedule, ScheduleActivity, Task
from app.models.user import User, UserProfile
from app.models.wellness import DailyJournal, FocusSession, Goal
from app.services.gamification import (
    compute_productivity_score,
    get_or_create_global_streak,
    recalculate_streaks,
)

MOTIVATIONAL_QUOTES = [
    {"quote": "Success is the product of daily habits—not once-in-a-lifetime transformations.", "author": "James Clear"},
    {"quote": "Small disciplined steps repeated every day create remarkable outcomes.", "author": "HabitFlow AI"},
    {"quote": "You do not rise to the level of your goals. You fall to the level of your systems.", "author": "James Clear"},
    {"quote": "Consistency beats intensity when building a life you love.", "author": "HabitFlow AI"},
    {"quote": "Protect your focus blocks like appointments with your future self.", "author": "HabitFlow AI"},
    {"quote": "Progress, not perfection, keeps your streak alive.", "author": "HabitFlow AI"},
    {"quote": "One focused hour today saves three stressful hours tomorrow.", "author": "HabitFlow AI"},
]


def _to_utc_date(dt: datetime) -> date:
    if dt.tzinfo is None:
        return dt.date()
    return dt.astimezone(timezone.utc).date()


def build_dashboard_summary(db: Session, user: User) -> Dict[str, Any]:
    today = date.today()
    start_7d = today - timedelta(days=6)

    habits = db.query(Habit).filter(Habit.user_id == user.id, Habit.is_active.is_(True)).all()
    total_active_habits = len(habits)

    completions_7d = (
        db.query(HabitCompletion)
        .filter(
            HabitCompletion.user_id == user.id,
            HabitCompletion.status == "completed",
            HabitCompletion.completed_date >= start_7d,
            HabitCompletion.completed_date <= today,
        )
        .all()
    )
    habits_completed_today = sum(1 for c in completions_7d if c.completed_date == today)
    today_completion_percent = (
        round((habits_completed_today / total_active_habits) * 100, 1)
        if total_active_habits > 0
        else 0.0
    )

    tasks = db.query(Task).filter(Task.user_id == user.id).all()
    pending_tasks_count = sum(1 for t in tasks if t.status != "completed")
    tasks_completed_today = sum(
        1 for t in tasks if t.status == "completed" and t.completed_at and _to_utc_date(t.completed_at) == today
    )

    today_schedule = (
        db.query(DailySchedule)
        .filter(DailySchedule.user_id == user.id, DailySchedule.schedule_date == today)
        .first()
    )
    schedule_completion_percent = 0.0
    if today_schedule:
        active_acts = [a for a in today_schedule.activities if a.status != "cancelled"]
        if active_acts:
            done_acts = sum(1 for a in active_acts if a.status == "completed")
            schedule_completion_percent = round((done_acts / len(active_acts)) * 100, 1)

    global_streak = recalculate_streaks(db, user.id)
    productivity_score = compute_productivity_score(db, user.id)

    focus_sessions_7d = (
        db.query(FocusSession)
        .filter(FocusSession.user_id == user.id, FocusSession.status == "completed")
        .all()
    )

    # 7-day chart
    habits_by_day: Dict[date, int] = defaultdict(int)
    for c in completions_7d:
        habits_by_day[c.completed_date] += 1

    tasks_by_day: Dict[date, int] = defaultdict(int)
    for t in tasks:
        if t.status == "completed" and t.completed_at:
            d = _to_utc_date(t.completed_at)
            if start_7d <= d <= today:
                tasks_by_day[d] += 1

    focus_by_day: Dict[date, int] = defaultdict(int)
    for fs in focus_sessions_7d:
        d = _to_utc_date(fs.started_at)
        if start_7d <= d <= today:
            focus_by_day[d] += fs.duration_minutes

    weekly_chart: List[Dict[str, Any]] = []
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        hc = habits_by_day[d]
        rate = round(min(100.0, (hc / total_active_habits) * 100), 1) if total_active_habits > 0 else 0.0
        weekly_chart.append(
            {
                "date": d.isoformat(),
                "day_label": d.strftime("%a"),
                "habits_completed": hc,
                "tasks_completed": tasks_by_day[d],
                "focus_minutes": focus_by_day[d],
                "completion_rate": rate,
            }
        )

    goals = (
        db.query(Goal)
        .filter(Goal.user_id == user.id, Goal.status == "active")
        .order_by(Goal.created_at.desc())
        .all()
    )
    goals_progress = [
        {
            "id": g.id,
            "title": g.title,
            "term": g.term,
            "progress_percent": g.progress_percent,
            "target_date": g.target_date.isoformat() if g.target_date else None,
        }
        for g in goals
    ]
    avg_goal_progress = (
        round(sum(g.progress_percent for g in goals) / len(goals), 1)
        if goals
        else 0.0
    )

    upcoming_reminders = (
        db.query(Reminder)
        .filter(Reminder.user_id == user.id, Reminder.is_enabled.is_(True))
        .order_by(Reminder.trigger_time.asc())
        .limit(6)
        .all()
    )

    recent_achievements = (
        db.query(Achievement)
        .filter(Achievement.user_id == user.id)
        .order_by(Achievement.unlocked_at.desc())
        .limit(5)
        .all()
    )

    quote = MOTIVATIONAL_QUOTES[today.toordinal() % len(MOTIVATIONAL_QUOTES)]

    return {
        "today_completion_percent": today_completion_percent,
        "habits_completed_today": habits_completed_today,
        "total_active_habits": total_active_habits,
        "tasks_completed_today": tasks_completed_today,
        "pending_tasks_count": pending_tasks_count,
        "schedule_completion_percent": schedule_completion_percent,
        "current_streak": global_streak.current_streak,
        "longest_streak": global_streak.longest_streak,
        "xp_points": global_streak.xp_points,
        "level": global_streak.level,
        "productivity_score": productivity_score,
        "weekly_chart": weekly_chart,
        "motivational_quote": quote,
        "goals_progress": goals_progress,
        "average_goal_progress": avg_goal_progress,
        "upcoming_reminders": [
            {
                "id": r.id,
                "title": r.title,
                "trigger_time": r.trigger_time,
                "reminder_type": r.reminder_type,
                "channel": r.channel,
            }
            for r in upcoming_reminders
        ],
        "recent_achievements": [
            {
                "badge_key": a.badge_key,
                "title": a.title,
                "icon": a.icon,
                "xp_reward": a.xp_reward,
                "unlocked_at": a.unlocked_at.isoformat(),
            }
            for a in recent_achievements
        ],
    }


def build_detailed_analytics(db: Session, user: User, range_key: str = "7d") -> Dict[str, Any]:
    days = 30 if range_key == "30d" else 7
    today = date.today()
    period_start = today - timedelta(days=days - 1)

    habits = db.query(Habit).filter(Habit.user_id == user.id).all()
    active_habits = [h for h in habits if h.is_active]
    habit_map = {h.id: h for h in habits}

    completions = (
        db.query(HabitCompletion)
        .filter(
            HabitCompletion.user_id == user.id,
            HabitCompletion.completed_date >= period_start,
            HabitCompletion.completed_date <= today,
        )
        .all()
    )
    completed_logs = [c for c in completions if c.status == "completed"]

    tasks = db.query(Task).filter(Task.user_id == user.id).all()
    completed_tasks_in_range = [
        t for t in tasks
        if t.status == "completed" and t.completed_at and period_start <= _to_utc_date(t.completed_at) <= today
    ]

    schedules = (
        db.query(DailySchedule)
        .filter(
            DailySchedule.user_id == user.id,
            DailySchedule.schedule_date >= period_start,
            DailySchedule.schedule_date <= today,
        )
        .all()
    )

    focus_sessions = db.query(FocusSession).filter(FocusSession.user_id == user.id).all()
    focus_in_range = [
        fs for fs in focus_sessions
        if fs.status == "completed" and period_start <= _to_utc_date(fs.started_at) <= today
    ]

    journals = (
        db.query(DailyJournal)
        .filter(
            DailyJournal.user_id == user.id,
            DailyJournal.journal_date >= period_start,
            DailyJournal.journal_date <= today,
        )
        .order_by(DailyJournal.journal_date.asc())
        .all()
    )

    # Daily series
    hc_by_day: Dict[date, int] = defaultdict(int)
    habit_minutes = 0
    for c in completed_logs:
        hc_by_day[c.completed_date] += 1
        h = habit_map.get(c.habit_id)
        habit_minutes += c.duration_actual_minutes or (h.duration_minutes if h else 20)

    tc_by_day: Dict[date, int] = defaultdict(int)
    for t in completed_tasks_in_range:
        tc_by_day[_to_utc_date(t.completed_at)] += 1

    fs_by_day: Dict[date, int] = defaultdict(int)
    for fs in focus_in_range:
        fs_by_day[_to_utc_date(fs.started_at)] += fs.duration_minutes

    active_count = len(active_habits)
    daily_series: List[Dict[str, Any]] = []
    for offset in range(days - 1, -1, -1):
        d = today - timedelta(days=offset)
        hc = hc_by_day[d]
        rate = round(min(100.0, (hc / active_count) * 100), 1) if active_count > 0 else 0.0
        daily_series.append(
            {
                "date": d.isoformat(),
                "day_label": d.strftime("%m/%d") if days == 30 else d.strftime("%a"),
                "habits_completed": hc,
                "tasks_completed": tc_by_day[d],
                "focus_minutes": fs_by_day[d],
                "completion_rate": rate,
            }
        )

    # Category breakdown (combine habit completions & scheduled activities)
    cat_completions: Dict[str, int] = defaultdict(int)
    cat_minutes: Dict[str, int] = defaultdict(int)
    for c in completed_logs:
        h = habit_map.get(c.habit_id)
        cat_name = h.category.name if (h and h.category) else "Personal Development"
        cat_completions[cat_name] += 1
        cat_minutes[cat_name] += c.duration_actual_minutes or (h.duration_minutes if h else 20)

    scheduled_minutes = 0
    completed_activity_minutes = 0
    for sched in schedules:
        for act in sched.activities:
            if act.status == "cancelled":
                continue
            scheduled_minutes += act.duration_minutes
            cat_minutes[act.category or "General"] += act.duration_minutes
            if act.status == "completed":
                completed_activity_minutes += act.duration_minutes

    all_cats = sorted(set(list(cat_completions.keys()) + list(cat_minutes.keys())))
    category_breakdown = [
        {
            "category": cat,
            "completions": cat_completions[cat],
            "minutes": cat_minutes[cat],
        }
        for cat in all_cats
    ]

    # Per-habit consistency
    streaks = {
        s.habit_id: s
        for s in db.query(HabitStreak)
        .filter(HabitStreak.user_id == user.id, HabitStreak.habit_id.isnot(None))
        .all()
    }
    comp_count_by_habit: Dict[str, int] = defaultdict(int)
    for c in completed_logs:
        comp_count_by_habit[c.habit_id] += 1

    habit_perf: List[Dict[str, Any]] = []
    for h in active_habits:
        cnt = comp_count_by_habit[h.id]
        rate = round(min(100.0, (cnt / days) * 100), 1)
        st = streaks.get(h.id)
        habit_perf.append(
            {
                "id": h.id,
                "name": h.name,
                "category": h.category.name if h.category else "General",
                "completions_in_range": cnt,
                "completion_rate": rate,
                "current_streak": st.current_streak if st else 0,
                "longest_streak": st.longest_streak if st else 0,
            }
        )

    most_consistent = sorted(
        habit_perf,
        key=lambda x: (-x["completion_rate"], -x["current_streak"], -x["completions_in_range"]),
    )[:5]
    needs_improvement = sorted(
        habit_perf,
        key=lambda x: (x["completion_rate"], x["current_streak"], x["completions_in_range"]),
    )[:5]

    total_focus_minutes = sum(fs.duration_minutes for fs in focus_in_range)
    overall_rate = (
        round(min(100.0, (len(completed_logs) / (active_count * days)) * 100), 1)
        if active_count > 0
        else 0.0
    )

    return {
        "range": "30d" if days == 30 else "7d",
        "period_start": period_start.isoformat(),
        "period_end": today.isoformat(),
        "daily_series": daily_series,
        "category_breakdown": category_breakdown,
        "most_consistent_habits": most_consistent,
        "needs_improvement_habits": needs_improvement,
        "time_spent": {
            "focus_minutes": total_focus_minutes,
            "scheduled_minutes": scheduled_minutes,
            "completed_activity_minutes": completed_activity_minutes,
            "habit_minutes": habit_minutes,
        },
        "mood_energy_trend": [
            {
                "date": j.journal_date.isoformat(),
                "mood_score": j.mood_score,
                "energy_score": j.energy_score,
            }
            for j in journals
        ],
        "summary_metrics": {
            "overall_completion_rate": overall_rate,
            "total_habit_completions": len(completed_logs),
            "total_tasks_completed": len(completed_tasks_in_range),
            "total_focus_sessions": len(focus_in_range),
            "total_focus_minutes": total_focus_minutes,
            "productivity_score": compute_productivity_score(db, user.id),
        },
    }


def generate_productivity_report(
    db: Session,
    user: User,
    report_type: str = "weekly",
) -> ProductivityReport:
    start_ts = time.perf_counter()
    normalized_type = "monthly" if report_type == "monthly" else "weekly"
    range_key = "30d" if normalized_type == "monthly" else "7d"

    detailed = build_detailed_analytics(db, user, range_key=range_key)
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    global_streak = get_or_create_global_streak(db, user.id)
    summary_m = detailed["summary_metrics"]

    top_habit = (
        detailed["most_consistent_habits"][0]["name"]
        if detailed["most_consistent_habits"]
        else "None logged yet"
    )
    weak_habit = (
        detailed["needs_improvement_habits"][0]["name"]
        if detailed["needs_improvement_habits"]
        else "N/A"
    )

    name = profile.full_name if profile and profile.full_name else user.email.split("@")[0]
    ai_summary = (
        f"{normalized_type.capitalize()} Progress Report for {name}: "
        f"Overall habit adherence reached {summary_m['overall_completion_rate']}% with "
        f"{summary_m['total_habit_completions']} habit completion(s), "
        f"{summary_m['total_tasks_completed']} task(s) completed, and "
        f"{summary_m['total_focus_minutes']} minutes of deep focus. "
        f"Current streak: {global_streak.current_streak} day(s) (Level {global_streak.level}, {global_streak.xp_points} XP). "
        f"Strongest habit: '{top_habit}'. Focus next on strengthening '{weak_habit}'."
    )

    report = ProductivityReport(
        user_id=user.id,
        report_type=normalized_type,
        period_start=date.fromisoformat(detailed["period_start"]),
        period_end=date.fromisoformat(detailed["period_end"]),
        metrics_json=detailed,
        ai_summary=ai_summary,
    )
    db.add(report)

    elapsed_ms = int((time.perf_counter() - start_ts) * 1000)
    db.add(
        AIUsageLog(
            user_id=user.id,
            feature="productivity_report",
            provider="rule_engine",
            model="habitflow-analytics-v1",
            tokens_used=0,
            latency_ms=elapsed_ms,
            success=True,
        )
    )
    db.commit()
    db.refresh(report)
    return report
