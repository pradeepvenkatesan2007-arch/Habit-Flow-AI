from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.habit import Achievement, Habit, HabitCompletion, HabitStreak
from app.models.notification import Notification
from app.models.schedule import Task
from app.models.user import User

HABIT_COMPLETION_XP = 20
TASK_COMPLETION_XP = 15
FOCUS_SESSION_XP = 10

BADGE_CATALOG: List[Dict[str, Any]] = [
    {
        "badge_key": "first_step",
        "title": "First Step",
        "description": "Complete your very first habit check-in.",
        "icon": "footprints",
        "xp_reward": 25,
        "criteria_type": "completions",
        "threshold": 1,
    },
    {
        "badge_key": "streak_3",
        "title": "3-Day Spark",
        "description": "Maintain a 3-day consecutive habit streak.",
        "icon": "flame",
        "xp_reward": 50,
        "criteria_type": "streak",
        "threshold": 3,
    },
    {
        "badge_key": "streak_7",
        "title": "Week Warrior",
        "description": "Maintain a 7-day consecutive habit streak.",
        "icon": "zap",
        "xp_reward": 100,
        "criteria_type": "streak",
        "threshold": 7,
    },
    {
        "badge_key": "streak_30",
        "title": "Monthly Master",
        "description": "Reach an extraordinary 30-day habit streak.",
        "icon": "crown",
        "xp_reward": 300,
        "criteria_type": "streak",
        "threshold": 30,
    },
    {
        "badge_key": "habits_10",
        "title": "Consistent Ten",
        "description": "Log 10 total habit completions.",
        "icon": "award",
        "xp_reward": 75,
        "criteria_type": "completions",
        "threshold": 10,
    },
    {
        "badge_key": "habits_50",
        "title": "Half-Century Hero",
        "description": "Log 50 total habit completions.",
        "icon": "trophy",
        "xp_reward": 200,
        "criteria_type": "completions",
        "threshold": 50,
    },
    {
        "badge_key": "habits_100",
        "title": "Century Legend",
        "description": "Log 100 total habit completions.",
        "icon": "star",
        "xp_reward": 500,
        "criteria_type": "completions",
        "threshold": 100,
    },
]


def calculate_level(xp_points: int) -> int:
    safe_xp = max(0, xp_points)
    return 1 + (safe_xp // 100)


def get_or_create_global_streak(db: Session, user_id: str) -> HabitStreak:
    streak = (
        db.query(HabitStreak)
        .filter(HabitStreak.user_id == user_id, HabitStreak.habit_id.is_(None))
        .first()
    )
    if not streak:
        streak = HabitStreak(
            user_id=user_id,
            habit_id=None,
            current_streak=0,
            longest_streak=0,
            total_completions=0,
            xp_points=0,
            level=1,
        )
        db.add(streak)
        db.flush()
    return streak


def get_or_create_habit_streak(db: Session, user_id: str, habit_id: str) -> HabitStreak:
    streak = (
        db.query(HabitStreak)
        .filter(HabitStreak.user_id == user_id, HabitStreak.habit_id == habit_id)
        .first()
    )
    if not streak:
        streak = HabitStreak(
            user_id=user_id,
            habit_id=habit_id,
            current_streak=0,
            longest_streak=0,
            total_completions=0,
            xp_points=0,
            level=1,
        )
        db.add(streak)
        db.flush()
    return streak


def award_global_xp(db: Session, user_id: str, xp_delta: int) -> HabitStreak:
    """Award positive XP (never applies negative penalties) and update level."""
    global_streak = get_or_create_global_streak(db, user_id)
    if xp_delta > 0:
        global_streak.xp_points = max(0, global_streak.xp_points + xp_delta)
    global_streak.level = calculate_level(global_streak.xp_points)
    db.flush()
    return global_streak


def _compute_streaks_from_dates(completed_dates: List[date], ref_date: Optional[date] = None) -> Tuple[int, int, Optional[date]]:
    """
    Compute (current_streak, longest_streak, last_completed_date) from distinct sorted dates.
    Compassionate restart: any miss breaks the run cleanly, and resuming restarts at 1 with 0 negative XP.
    """
    if not completed_dates:
        return 0, 0, None

    unique_sorted = sorted(set(completed_dates))
    longest = 1
    run = 1
    for idx in range(1, len(unique_sorted)):
        if (unique_sorted[idx] - unique_sorted[idx - 1]).days == 1:
            run += 1
            if run > longest:
                longest = run
        else:
            run = 1

    last_date = unique_sorted[-1]
    today = ref_date or date.today()
    # Streak is active if completed today or yesterday (or future-dated test check-ins)
    if last_date >= today - timedelta(days=1):
        current = run
    else:
        current = 0
    return current, longest, last_date


def _compute_weekly_monthly_streaks(completed_dates: List[date]) -> Tuple[int, int, int, int]:
    """Return (weekly_streak, monthly_streak, weekly_completions_7d, monthly_completions_30d)."""
    today = date.today()
    if not completed_dates:
        return 0, 0, 0, 0

    week_cutoff = today - timedelta(days=6)
    month_cutoff = today - timedelta(days=29)
    weekly_7d = sum(1 for d in completed_dates if week_cutoff <= d <= today)
    monthly_30d = sum(1 for d in completed_dates if month_cutoff <= d <= today)

    # Consecutive ISO weeks (Monday-based week starts)
    week_starts = sorted({d - timedelta(days=d.weekday()) for d in completed_dates})
    current_week_start = today - timedelta(days=today.weekday())
    weekly_streak = 0
    if week_starts:
        run = 1
        for i in range(1, len(week_starts)):
            if (week_starts[i] - week_starts[i - 1]).days == 7:
                run += 1
            else:
                run = 1
        if week_starts[-1] >= current_week_start - timedelta(days=7):
            weekly_streak = run

    # Consecutive calendar months
    ym_set = sorted({(d.year, d.month) for d in completed_dates})
    monthly_streak = 0
    if ym_set:
        def _ym_diff(a: Tuple[int, int], b: Tuple[int, int]) -> int:
            return (b[0] - a[0]) * 12 + (b[1] - a[1])

        run = 1
        for i in range(1, len(ym_set)):
            if _ym_diff(ym_set[i - 1], ym_set[i]) == 1:
                run += 1
            else:
                run = 1
        cur_ym = (today.year, today.month)
        if _ym_diff(ym_set[-1], cur_ym) <= 1:
            monthly_streak = run

    return weekly_streak, monthly_streak, weekly_7d, monthly_30d


def recalculate_streaks(db: Session, user_id: str, habit_id: Optional[str] = None) -> HabitStreak:
    """Recalculate habit-level (if habit_id) and global streaks from HabitCompletion rows."""
    if habit_id is not None:
        habit_rows = (
            db.query(HabitCompletion)
            .filter(
                HabitCompletion.user_id == user_id,
                HabitCompletion.habit_id == habit_id,
                HabitCompletion.status == "completed",
            )
            .all()
        )
        habit_dates = [r.completed_date for r in habit_rows]
        cur, lng, last_d = _compute_streaks_from_dates(habit_dates)
        h_streak = get_or_create_habit_streak(db, user_id, habit_id)
        h_streak.current_streak = cur
        h_streak.longest_streak = max(h_streak.longest_streak, lng)
        h_streak.total_completions = len(habit_rows)
        h_streak.last_completed_date = last_d
        h_streak.level = calculate_level(h_streak.xp_points)

    # Always recalculate global streak
    all_completed = (
        db.query(HabitCompletion)
        .filter(
            HabitCompletion.user_id == user_id,
            HabitCompletion.status == "completed",
        )
        .all()
    )
    all_dates = [r.completed_date for r in all_completed]
    g_cur, g_lng, g_last = _compute_streaks_from_dates(all_dates)
    g_streak = get_or_create_global_streak(db, user_id)
    g_streak.current_streak = g_cur
    g_streak.longest_streak = max(g_streak.longest_streak, g_lng)
    g_streak.total_completions = len(all_completed)
    g_streak.last_completed_date = g_last
    g_streak.level = calculate_level(g_streak.xp_points)
    db.flush()
    return g_streak


def check_and_unlock_badges(db: Session, user_id: str) -> List[Achievement]:
    """Check badge thresholds and unlock any newly earned achievements + notify user."""
    global_streak = get_or_create_global_streak(db, user_id)
    all_streaks = db.query(HabitStreak).filter(HabitStreak.user_id == user_id).all()
    max_streak = max(
        [s.longest_streak for s in all_streaks] + [s.current_streak for s in all_streaks] + [0]
    )
    total_completions = global_streak.total_completions

    existing_keys = {
        row[0]
        for row in db.query(Achievement.badge_key).filter(Achievement.user_id == user_id).all()
    }

    newly_unlocked: List[Achievement] = []
    bonus_xp = 0
    for badge in BADGE_CATALOG:
        key = badge["badge_key"]
        if key in existing_keys:
            continue
        earned = False
        if badge["criteria_type"] == "completions" and total_completions >= badge["threshold"]:
            earned = True
        elif badge["criteria_type"] == "streak" and max_streak >= badge["threshold"]:
            earned = True

        if earned:
            ach = Achievement(
                user_id=user_id,
                badge_key=key,
                title=badge["title"],
                description=badge["description"],
                icon=badge["icon"],
                xp_reward=badge["xp_reward"],
            )
            db.add(ach)
            newly_unlocked.append(ach)
            bonus_xp += badge["xp_reward"]
            db.add(
                Notification(
                    user_id=user_id,
                    title=f"Badge Unlocked: {badge['title']}!",
                    message=f"{badge['description']} (+{badge['xp_reward']} XP)",
                    notification_type="achievement",
                    action_url="/habits",
                )
            )

    if bonus_xp > 0:
        award_global_xp(db, user_id, bonus_xp)

    db.flush()
    return newly_unlocked


def compute_productivity_score(db: Session, user_id: str) -> int:
    """Compute 0-100 productivity score from recent 7d habits, tasks, and streak."""
    today = date.today()
    start_7d = today - timedelta(days=6)
    active_habits = (
        db.query(Habit)
        .filter(Habit.user_id == user_id, Habit.is_active.is_(True))
        .count()
    )
    completions_7d = (
        db.query(HabitCompletion)
        .filter(
            HabitCompletion.user_id == user_id,
            HabitCompletion.status == "completed",
            HabitCompletion.completed_date >= start_7d,
            HabitCompletion.completed_date <= today,
        )
        .count()
    )

    habit_score = 0.0
    if active_habits > 0:
        possible = active_habits * 7
        habit_score = min(1.0, completions_7d / max(1, possible)) * 55.0
    elif completions_7d > 0:
        habit_score = 40.0

    total_tasks = db.query(Task).filter(Task.user_id == user_id).count()
    completed_tasks = (
        db.query(Task).filter(Task.user_id == user_id, Task.status == "completed").count()
    )
    task_score = (completed_tasks / total_tasks) * 25.0 if total_tasks > 0 else 10.0

    global_streak = get_or_create_global_streak(db, user_id)
    streak_score = min(20.0, global_streak.current_streak * 3.0)

    return max(0, min(100, round(habit_score + task_score + streak_score)))


def build_gamification_summary(db: Session, user_id: str) -> Dict[str, Any]:
    global_streak = recalculate_streaks(db, user_id)
    all_completed_dates = [
        row[0]
        for row in db.query(HabitCompletion.completed_date)
        .filter(HabitCompletion.user_id == user_id, HabitCompletion.status == "completed")
        .all()
    ]
    weekly_streak, monthly_streak, weekly_7d, monthly_30d = _compute_weekly_monthly_streaks(all_completed_dates)

    unlocked_rows = (
        db.query(Achievement)
        .filter(Achievement.user_id == user_id)
        .order_by(Achievement.unlocked_at.desc())
        .all()
    )
    unlocked_map = {a.badge_key: a for a in unlocked_rows}

    unlocked_badges: List[Dict[str, Any]] = []
    locked_badges: List[Dict[str, Any]] = []
    for badge in BADGE_CATALOG:
        ach = unlocked_map.get(badge["badge_key"])
        entry = {
            "badge_key": badge["badge_key"],
            "title": badge["title"],
            "description": badge["description"],
            "icon": badge["icon"],
            "xp_reward": badge["xp_reward"],
            "unlocked": ach is not None,
            "unlocked_at": ach.unlocked_at.isoformat() if ach else None,
        }
        if ach is not None:
            unlocked_badges.append(entry)
        else:
            locked_badges.append(entry)

    xp = global_streak.xp_points
    level = calculate_level(xp)
    xp_in_level = xp % 100

    return {
        "current_streak": global_streak.current_streak,
        "longest_streak": global_streak.longest_streak,
        "total_completions": global_streak.total_completions,
        "weekly_streak": weekly_streak,
        "monthly_streak": monthly_streak,
        "weekly_completions": weekly_7d,
        "monthly_completions": monthly_30d,
        "xp_points": xp,
        "level": level,
        "xp_to_next_level": 100 - xp_in_level,
        "xp_progress_in_level": xp_in_level,
        "level_progress_percent": xp_in_level,
        "productivity_score": compute_productivity_score(db, user_id),
        "unlocked_badges": unlocked_badges,
        "locked_badges": locked_badges,
        "achievements": unlocked_badges,
    }


def record_habit_check_in(
    db: Session,
    user: User,
    habit: Habit,
    target_date: date,
    status_val: str = "completed",
    duration_actual_minutes: Optional[int] = None,
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Idempotent habit completion/skip/miss handler.
    Awards +20 XP when transitioning to 'completed' on target_date; never penalizes with negative XP.
    """
    existing = (
        db.query(HabitCompletion)
        .filter(
            HabitCompletion.habit_id == habit.id,
            HabitCompletion.completed_date == target_date,
        )
        .first()
    )

    xp_earned = 0
    if existing is None:
        completion = HabitCompletion(
            habit_id=habit.id,
            user_id=user.id,
            completed_date=target_date,
            status=status_val,
            duration_actual_minutes=duration_actual_minutes,
            notes=notes,
        )
        db.add(completion)
        if status_val == "completed":
            xp_earned += HABIT_COMPLETION_XP
    else:
        prev_status = existing.status
        existing.status = status_val
        if duration_actual_minutes is not None:
            existing.duration_actual_minutes = duration_actual_minutes
        if notes is not None:
            existing.notes = notes
        completion = existing
        # Idempotent: only award XP if not previously completed for this date
        if prev_status != "completed" and status_val == "completed":
            xp_earned += HABIT_COMPLETION_XP

    db.flush()

    if xp_earned > 0:
        h_streak = get_or_create_habit_streak(db, user.id, habit.id)
        h_streak.xp_points += xp_earned
        award_global_xp(db, user.id, xp_earned)

    recalculate_streaks(db, user.id, habit_id=habit.id)
    newly_unlocked = check_and_unlock_badges(db, user.id)
    xp_earned += sum(a.xp_reward for a in newly_unlocked)

    db.commit()
    db.refresh(completion)

    return {
        "completion": completion,
        "xp_earned": xp_earned,
        "newly_unlocked_badges": [
            {
                "badge_key": a.badge_key,
                "title": a.title,
                "description": a.description,
                "icon": a.icon,
                "xp_reward": a.xp_reward,
                "unlocked_at": a.unlocked_at.isoformat(),
            }
            for a in newly_unlocked
        ],
        "gamification": build_gamification_summary(db, user.id),
    }
