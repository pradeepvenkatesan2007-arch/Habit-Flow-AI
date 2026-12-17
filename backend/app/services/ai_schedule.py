import json
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ai import AIUsageLog
from app.models.habit import Habit, HabitCategory, HabitStreak
from app.models.notification import Notification, Reminder
from app.models.schedule import DailySchedule, ScheduleActivity, Task
from app.models.user import User, UserPreference, UserProfile


def parse_hhmm(value: Optional[str], fallback_minutes: int = 0) -> int:
    if not value or ":" not in value:
        return fallback_minutes
    try:
        h, m = value.strip().split(":", 1)
        hour = int(h)
        minute = int(m)
        if 0 <= hour < 24 and 0 <= minute < 60:
            return hour * 60 + minute
    except (ValueError, AttributeError):
        pass
    return fallback_minutes


def is_valid_hhmm(value: Optional[str]) -> bool:
    if not value or ":" not in value:
        return False
    parts = value.strip().split(":")
    if len(parts) != 2:
        return False
    try:
        hour = int(parts[0])
        minute = int(parts[1])
        return 0 <= hour < 24 and 0 <= minute < 60
    except ValueError:
        return False


def format_hhmm(minutes: int) -> str:
    minutes = max(0, min(minutes, 23 * 60 + 59))
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def compute_end_time(start_time: str, duration_minutes: int) -> str:
    start_min = parse_hhmm(start_time, 9 * 60)
    end_min = min(23 * 60 + 59, start_min + max(5, duration_minutes))
    return format_hhmm(end_min)


def compute_duration(start_time: str, end_time: str) -> int:
    return parse_hhmm(end_time, 0) - parse_hhmm(start_time, 0)


def _get_or_create_profile(db: Session, user: User) -> UserProfile:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id, full_name=user.email.split("@")[0])
        db.add(profile)
        db.flush()
    return profile


def _get_or_create_preferences(db: Session, user: User) -> UserPreference:
    prefs = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not prefs:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
        db.flush()
    return prefs


def find_conflicts(
    activities: List[ScheduleActivity],
    start_time: str,
    end_time: str,
    exclude_activity_id: Optional[str] = None,
) -> List[ScheduleActivity]:
    """Return existing non-cancelled activities that overlap [start_time, end_time)."""
    req_start = parse_hhmm(start_time, -1)
    req_end = parse_hhmm(end_time, -1)
    if req_start < 0 or req_end <= req_start:
        return []

    conflicts: List[ScheduleActivity] = []
    for act in activities:
        if exclude_activity_id and act.id == exclude_activity_id:
            continue
        if act.status == "cancelled":
            continue
        act_start = parse_hhmm(act.start_time, 0)
        act_end = parse_hhmm(act.end_time, 0)
        if req_start < act_end and act_start < req_end:
            conflicts.append(act)
    return conflicts


def find_schedule_internal_conflicts(activities: List[ScheduleActivity]) -> List[Dict[str, Any]]:
    """Detect pairwise overlaps among activities in a single schedule."""
    active = [a for a in activities if a.status != "cancelled"]
    active.sort(key=lambda a: parse_hhmm(a.start_time, 0))
    pairs: List[Dict[str, Any]] = []
    for i in range(len(active)):
        a1 = active[i]
        s1, e1 = parse_hhmm(a1.start_time, 0), parse_hhmm(a1.end_time, 0)
        for j in range(i + 1, len(active)):
            a2 = active[j]
            s2, e2 = parse_hhmm(a2.start_time, 0), parse_hhmm(a2.end_time, 0)
            if s2 < e1 and s1 < e2:
                pairs.append(
                    {
                        "activity_id": a1.id,
                        "activity_title": a1.title,
                        "conflicting_with_id": a2.id,
                        "conflicting_with_title": a2.title,
                        "overlap_start": format_hhmm(max(s1, s2)),
                        "overlap_end": format_hhmm(min(e1, e2)),
                    }
                )
    return pairs


def _day_bounds(
    profile: UserProfile,
    preferences: UserPreference,
    target_date: date,
) -> Tuple[int, int]:
    is_weekend = target_date.weekday() >= 5
    wake_str = preferences.weekend_wake_time if is_weekend else profile.wake_up_time
    sleep_str = preferences.weekend_sleep_time if is_weekend else profile.sleep_time
    wake_min = parse_hhmm(wake_str, 7 * 60)
    sleep_min = parse_hhmm(sleep_str, 23 * 60)
    if sleep_min <= wake_min + 120:
        sleep_min = min(23 * 60 + 45, wake_min + 15 * 60)
    return wake_min, sleep_min


def find_free_slots(
    db: Session,
    user: User,
    target_date: date,
    min_minutes: int = 30,
    schedule: Optional[DailySchedule] = None,
) -> List[Dict[str, Any]]:
    """Compute open time windows between wake and sleep times on target_date."""
    profile = _get_or_create_profile(db, user)
    preferences = _get_or_create_preferences(db, user)
    wake_min, sleep_min = _day_bounds(profile, preferences, target_date)

    if schedule is None:
        schedule = (
            db.query(DailySchedule)
            .filter(DailySchedule.user_id == user.id, DailySchedule.schedule_date == target_date)
            .first()
        )

    intervals: List[Tuple[int, int]] = []
    if schedule is not None:
        for act in schedule.activities:
            if act.status == "cancelled":
                continue
            s = max(wake_min, parse_hhmm(act.start_time, 0))
            e = min(sleep_min, parse_hhmm(act.end_time, 0))
            if e > s:
                intervals.append((s, e))

    intervals.sort(key=lambda x: x[0])
    merged: List[Tuple[int, int]] = []
    for s, e in intervals:
        if not merged or s > merged[-1][1]:
            merged.append((s, e))
        else:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))

    free_slots: List[Dict[str, Any]] = []
    cursor = wake_min
    for s, e in merged:
        if s - cursor >= min_minutes:
            free_slots.append(
                {
                    "start_time": format_hhmm(cursor),
                    "end_time": format_hhmm(s),
                    "duration_minutes": s - cursor,
                }
            )
        cursor = max(cursor, e)

    if sleep_min - cursor >= min_minutes:
        free_slots.append(
            {
                "start_time": format_hhmm(cursor),
                "end_time": format_hhmm(sleep_min),
                "duration_minutes": sleep_min - cursor,
            }
        )
    return free_slots


def _habit_applies_to_date(habit: Habit, target_date: date) -> bool:
    if not habit.is_active:
        return False
    if habit.start_date and target_date < habit.start_date:
        return False
    if habit.frequency_type == "custom" and habit.custom_days_json:
        return target_date.weekday() in habit.custom_days_json
    if habit.frequency_type == "weekly":
        # Default weekly cadence on Mon/Wed/Fri or custom days if supplied
        days = habit.custom_days_json or [0, 2, 4]
        return target_date.weekday() in days
    return True


def _place_block(
    occupied: List[Tuple[int, int]],
    preferred_start: int,
    duration: int,
    window_start: int,
    window_end: int,
) -> Optional[Tuple[int, int]]:
    """Find a non-overlapping [s, s + duration] inside [window_start, window_end], closest to preferred_start."""
    if duration <= 0 or window_end - window_start < duration:
        return None

    sorted_occ = sorted(occupied, key=lambda x: x[0])

    def _is_free(cand_start: int, cand_end: int) -> bool:
        if cand_start < window_start or cand_end > window_end:
            return False
        for os, oe in sorted_occ:
            if cand_start < oe and os < cand_end:
                return False
        return True

    clamped = max(window_start, min(preferred_start, window_end - duration))
    if _is_free(clamped, clamped + duration):
        return (clamped, clamped + duration)

    # Collect gaps inside [window_start, window_end]
    gaps: List[Tuple[int, int]] = []
    cur = window_start
    for os, oe in sorted_occ:
        if oe <= window_start or os >= window_end:
            continue
        if os > cur:
            gaps.append((cur, min(os, window_end)))
        cur = max(cur, min(oe, window_end))
    if cur < window_end:
        gaps.append((cur, window_end))

    best: Optional[Tuple[int, int]] = None
    best_dist = 10**9
    for gs, ge in gaps:
        if ge - gs < duration:
            continue
        # Snap to nearest edge of gap relative to preferred_start
        if preferred_start <= gs:
            cand = gs
        elif preferred_start + duration >= ge:
            cand = ge - duration
        else:
            cand = preferred_start
        dist = abs(cand - preferred_start)
        if dist < best_dist:
            best_dist = dist
            best = (cand, cand + duration)
    return best


def _try_llm_schedule(
    profile: UserProfile,
    preferences: UserPreference,
    target_date: date,
    mode: str,
    habits: List[Habit],
    tasks: List[Task],
    wake_min: int,
    sleep_min: int,
) -> Optional[Tuple[List[Dict[str, Any]], str, str, int]]:
    """
    Attempt optional LLM schedule generation via OpenAI or Gemini using httpx.
    Returns (blocks, provider, model, tokens_used) if valid JSON produced, else None.
    """
    provider = ""
    model = ""
    if settings.OPENAI_API_KEY:
        provider = "openai"
        model = "gpt-4o-mini"
    elif settings.GEMINI_API_KEY:
        provider = "gemini"
        model = "gemini-2.0-flash"
    else:
        return None

    prompt_payload = {
        "date": target_date.isoformat(),
        "mode": mode,
        "wake_up_time": format_hhmm(wake_min),
        "sleep_time": format_hhmm(sleep_min),
        "work_start_time": profile.work_start_time,
        "work_end_time": profile.work_end_time,
        "occupation": profile.occupation,
        "daily_free_time_minutes": profile.daily_free_time_minutes,
        "interests": profile.interests_json,
        "fitness_goals": profile.fitness_goals,
        "learning_goals": profile.learning_goals,
        "short_term_goals": profile.short_term_goals,
        "long_term_goals": profile.long_term_goals,
        "habits": [
            {"name": h.name, "preferred_time": h.preferred_time, "duration_minutes": h.duration_minutes}
            for h in habits
        ],
        "tasks": [
            {
                "title": t.title,
                "priority": t.priority,
                "start_time": t.start_time,
                "end_time": t.end_time,
                "estimated_minutes": t.estimated_minutes,
            }
            for t in tasks
        ],
    }

    system_msg = (
        "You are HabitFlow AI Planner. Return ONLY a strict JSON object with keys "
        "'summary' (string) and 'activities' (array of objects with keys: "
        "title, description, category, start_time (HH:MM), end_time (HH:MM), priority (high|medium|low), "
        "source (ai|habit|task), color (hex)). All times must be non-overlapping within wake_up_time and sleep_time."
    )

    try:
        tokens_used = 0
        raw_text = ""
        with httpx.Client(timeout=12.0) as client:
            if provider == "openai":
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                    json={
                        "model": model,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {"role": "system", "content": system_msg},
                            {"role": "user", "content": json.dumps(prompt_payload)},
                        ],
                        "temperature": 0.4,
                    },
                )
                resp.raise_for_status()
                body = resp.json()
                raw_text = body["choices"][0]["message"]["content"]
                tokens_used = int(body.get("usage", {}).get("total_tokens", 0))
            else:
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                    f"?key={settings.GEMINI_API_KEY}"
                )
                resp = client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": f"{system_msg}\n\n{json.dumps(prompt_payload)}"}]}],
                        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.4},
                    },
                )
                resp.raise_for_status()
                body = resp.json()
                raw_text = body["candidates"][0]["content"]["parts"][0]["text"]
                tokens_used = int(body.get("usageMetadata", {}).get("totalTokenCount", 0))

        parsed = json.loads(raw_text)
        activities = parsed.get("activities", [])
        if not isinstance(activities, list) or len(activities) < 3:
            return None

        validated: List[Dict[str, Any]] = []
        occupied: List[Tuple[int, int]] = []
        for item in activities:
            if not isinstance(item, dict):
                return None
            st = str(item.get("start_time", ""))
            et = str(item.get("end_time", ""))
            if not is_valid_hhmm(st) or not is_valid_hhmm(et):
                return None
            s_min = parse_hhmm(st, -1)
            e_min = parse_hhmm(et, -1)
            if s_min < wake_min or e_min > sleep_min or e_min - s_min < 10:
                return None
            for os, oe in occupied:
                if s_min < oe and os < e_min:
                    return None
            occupied.append((s_min, e_min))
            prio = str(item.get("priority", "medium")).lower()
            if prio not in ("high", "medium", "low"):
                prio = "medium"
            src = str(item.get("source", "ai")).lower()
            if src not in ("ai", "habit", "task", "manual"):
                src = "ai"
            validated.append(
                {
                    "title": str(item.get("title", "Focus Block"))[:200],
                    "description": str(item.get("description", ""))[:500],
                    "category": str(item.get("category", "Productivity"))[:80],
                    "start_time": format_hhmm(s_min),
                    "end_time": format_hhmm(e_min),
                    "duration_minutes": e_min - s_min,
                    "priority": prio,
                    "source": src,
                    "source_id": None,
                    "color": str(item.get("color", "#6366f1"))[:30],
                }
            )
        return validated, provider, model, tokens_used
    except Exception:
        return None


def _build_deterministic_schedule(
    user: User,
    profile: UserProfile,
    preferences: UserPreference,
    target_date: date,
    mode: str,
    habits: List[Habit],
    tasks: List[Task],
) -> Tuple[List[Dict[str, Any]], str]:
    wake_min, sleep_min = _day_bounds(profile, preferences, target_date)
    work_start = parse_hhmm(profile.work_start_time, 9 * 60)
    work_end = parse_hhmm(profile.work_end_time, 17 * 60)
    occupation = (profile.occupation or "Focus").strip()
    interests = [str(i).strip() for i in (profile.interests_json or []) if str(i).strip()]
    free_budget = max(30, min(profile.daily_free_time_minutes or 120, 480))

    blocks: List[Dict[str, Any]] = []
    occupied: List[Tuple[int, int]] = []

    def add_block(
        pref_start: int,
        duration: int,
        title: str,
        description: str,
        category: str,
        priority: str,
        source: str,
        color: str,
        source_id: Optional[str] = None,
        win_start: Optional[int] = None,
        win_end: Optional[int] = None,
    ) -> bool:
        ws = wake_min if win_start is None else max(wake_min, win_start)
        we = sleep_min if win_end is None else min(sleep_min, win_end)
        slot = _place_block(occupied, pref_start, duration, ws, we)
        if slot is None:
            return False
        s, e = slot
        occupied.append((s, e))
        blocks.append(
            {
                "title": title[:200],
                "description": description,
                "category": category,
                "start_time": format_hhmm(s),
                "end_time": format_hhmm(e),
                "duration_minutes": e - s,
                "priority": priority,
                "source": source,
                "source_id": source_id,
                "color": color,
            }
        )
        return True

    # 1. Morning routine & breakfast right after wake_up_time
    morning_dur = 30 if mode == "weekday" else 40
    add_block(
        wake_min,
        morning_dur,
        "Morning Routine, Hydration & Breakfast",
        f"Wake at {format_hhmm(wake_min)}, hydrate, and enjoy a balanced breakfast.",
        "Daily Lifestyle",
        "high",
        "ai",
        "#f97316",
    )

    # 2. Evening wind-down & plan tomorrow reserved at end of day
    wind_dur = 35
    add_block(
        sleep_min - wind_dur,
        wind_dur,
        "Evening Wind-Down & Plan Tomorrow",
        "Digital sunset, gratitude check-in, and set tomorrow's top priorities.",
        "Mental Wellness",
        "medium",
        "ai",
        "#8b5cf6",
    )

    # 3. Scheduled tasks for target_date take explicit priority
    for task in tasks:
        dur = max(15, min(task.estimated_minutes or 30, 180))
        if task.start_time and is_valid_hhmm(task.start_time):
            t_start = parse_hhmm(task.start_time, wake_min + 60)
            if task.end_time and is_valid_hhmm(task.end_time):
                t_end = parse_hhmm(task.end_time, t_start + dur)
                if t_end > t_start:
                    dur = t_end - t_start
        else:
            t_start = work_start if mode == "weekday" else wake_min + 90
        add_block(
            t_start,
            dur,
            f"Task: {task.title}",
            task.description or f"Scheduled task ({task.priority} priority).",
            task.category or "Productivity",
            task.priority if task.priority in ("high", "medium", "low") else "medium",
            "task",
            "#0ea5e9",
            source_id=task.id,
        )

    # 4. Core work / study structure in weekday mode (with lunch & short break)
    if mode == "weekday" and work_end > work_start and work_end > wake_min + 60:
        eff_ws = max(wake_min + morning_dur + 5, work_start)
        eff_we = min(sleep_min - wind_dur - 15, work_end)
        work_span = eff_we - eff_ws
        if work_span >= 180:
            lunch_start = max(eff_ws + 90, min(12 * 60 + 30, eff_we - 105))
            # Morning deep work
            add_block(
                eff_ws,
                min(150, max(60, lunch_start - eff_ws - 10)),
                f"{occupation} — Morning Deep Work",
                f"High-focus {occupation.lower()} block during peak morning energy.",
                "Career Development",
                "high",
                "ai",
                "#6366f1",
                win_start=eff_ws,
                win_end=lunch_start,
            )
            # Mid-morning micro break if space
            if lunch_start - eff_ws >= 140:
                add_block(
                    lunch_start - 15,
                    15,
                    "Midday Posture & Hydration Break",
                    "Stand up, stretch, and drink water.",
                    "Health and Fitness",
                    "low",
                    "ai",
                    "#14b8a6",
                    win_start=eff_ws,
                    win_end=lunch_start,
                )
            # Lunch
            add_block(
                lunch_start,
                45,
                "Lunch & Screen-Free Recharge",
                "Nourishing lunch away from notifications.",
                "Daily Lifestyle",
                "medium",
                "ai",
                "#10b981",
                win_start=eff_ws,
                win_end=eff_we,
            )
            # Afternoon work
            afternoon_start = lunch_start + 50
            if eff_we - afternoon_start >= 45:
                add_block(
                    afternoon_start,
                    min(180, eff_we - afternoon_start),
                    f"{occupation} — Afternoon Execution",
                    f"Collaborative sessions, reviews, and {occupation.lower()} deliverables.",
                    "Productivity",
                    "high",
                    "ai",
                    "#f59e0b",
                    win_start=afternoon_start,
                    win_end=eff_we,
                )
        elif work_span >= 45:
            add_block(
                eff_ws,
                work_span,
                f"{occupation} Focus Session",
                f"Dedicated {occupation.lower()} block.",
                "Career Development",
                "high",
                "ai",
                "#6366f1",
                win_start=eff_ws,
                win_end=eff_we,
            )
    else:
        # Weekend or vacation lunch + restorative rhythm
        lunch_pref = max(wake_min + 180, 12 * 60 + 30)
        add_block(
            lunch_pref,
            45,
            "Relaxed Lunch & Midday Pause",
            "Slow-paced meal and mindful rest." if mode == "vacation" else "Weekend lunch & recharge.",
            "Daily Lifestyle",
            "medium",
            "ai",
            "#10b981",
        )

    # 5. Dinner block
    dinner_pref = max(
        (work_end + 45) if mode == "weekday" else wake_min + 480,
        min(19 * 60 + 30, sleep_min - 90),
    )
    add_block(
        dinner_pref,
        45,
        "Dinner & Unplug",
        "Enjoy dinner and transition into your evening rhythm.",
        "Daily Lifestyle",
        "medium",
        "ai",
        "#14b8a6",
    )

    # 6. Place active user habits (respecting preferred_time and avoiding work overlap when possible)
    used_free_minutes = 0
    for habit in habits:
        if not _habit_applies_to_date(habit, target_date):
            continue
        dur = max(10, min(habit.duration_minutes or 30, 120))
        pref_min = parse_hhmm(habit.preferred_time, wake_min + morning_dur + 10)
        placed = add_block(
            pref_min,
            dur,
            habit.name,
            habit.description or f"Daily habit: {habit.name}.",
            habit.category.name if habit.category else "Personal Development",
            "medium",
            "habit",
            habit.category.color if habit.category else "#3b82f6",
            source_id=habit.id,
        )
        if placed:
            used_free_minutes += dur

    # 7. Personalized goal & interest blocks scaled to daily_free_time_minutes
    remaining_free = max(0, free_budget - used_free_minutes)

    if profile.fitness_goals and remaining_free >= 20:
        has_fitness_block = any("fitness" in b["title"].lower() or b["category"] == "Health and Fitness" and b["source"] == "habit" for b in blocks)
        if not has_fitness_block:
            fit_dur = min(45, max(25, remaining_free // 2))
            pref_fit = wake_min + morning_dur + 10 if (work_start - wake_min >= 80 or mode != "weekday") else work_end + 15
            if add_block(
                pref_fit,
                fit_dur,
                f"Fitness Goal: {profile.fitness_goals[:60]}",
                profile.fitness_goals,
                "Health and Fitness",
                "high",
                "ai",
                "#10b981",
            ):
                remaining_free -= fit_dur

    if profile.learning_goals and remaining_free >= 20:
        learn_dur = min(45, max(25, remaining_free // 2))
        pref_learn = work_end + 60 if mode == "weekday" else wake_min + 120
        if add_block(
            pref_learn,
            learn_dur,
            f"Learning Focus: {profile.learning_goals[:60]}",
            profile.learning_goals,
            "Education and Learning",
            "medium",
            "ai",
            "#3b82f6",
        ):
            remaining_free -= learn_dur

    if profile.short_term_goals and remaining_free >= 20:
        goal_dur = min(35, remaining_free)
        pref_goal = work_end + 110 if mode == "weekday" else wake_min + 240
        if add_block(
            pref_goal,
            goal_dur,
            f"Goal Sprint: {profile.short_term_goals[:55]}",
            f"Advance short-term goal: {profile.short_term_goals}"
            + (f" (aligned with long-term: {profile.long_term_goals})" if profile.long_term_goals else ""),
            "Personal Development",
            "medium",
            "ai",
            "#a855f7",
        ):
            remaining_free -= goal_dur

    if interests and remaining_free >= 20:
        hobby_dur = min(45, max(20, remaining_free))
        interest_label = ", ".join(interests[:3])
        pref_hobby = min(sleep_min - wind_dur - hobby_dur - 10, max(wake_min + 180, dinner_pref - 60))
        add_block(
            pref_hobby,
            hobby_dur,
            f"Interests & Recharge: {interest_label[:50]}",
            f"Personal time dedicated to {interest_label}.",
            "Personal Development",
            "low",
            "ai",
            "#ec4899",
        )

    blocks.sort(key=lambda b: parse_hhmm(b["start_time"], 0))
    display_name = profile.full_name or user.email.split("@")[0]
    summary = (
        f"Personalized {mode} schedule for {display_name} ({occupation}) "
        f"from {format_hhmm(wake_min)} to {format_hhmm(sleep_min)}."
    )
    return blocks, summary


def generate_daily_schedule(
    db: Session,
    user: User,
    target_date: date,
    mode: Optional[str] = None,
    force_regenerate: bool = False,
) -> DailySchedule:
    """
    Generate (or return existing) personalized DailySchedule for (user, target_date).
    Supports optional LLM generation with strict validation and safe deterministic fallback.
    """
    start_ts = time.perf_counter()
    existing = (
        db.query(DailySchedule)
        .filter(DailySchedule.user_id == user.id, DailySchedule.schedule_date == target_date)
        .first()
    )
    if existing and not force_regenerate:
        return existing

    profile = _get_or_create_profile(db, user)
    preferences = _get_or_create_preferences(db, user)

    is_weekend = target_date.weekday() >= 5
    resolved_mode = mode or ("vacation" if preferences.vacation_mode else ("weekend" if is_weekend else "weekday"))
    if resolved_mode not in ("weekday", "weekend", "vacation"):
        resolved_mode = "weekday"

    habits = (
        db.query(Habit)
        .filter(Habit.user_id == user.id, Habit.is_active.is_(True))
        .order_by(Habit.created_at.asc())
        .all()
    )
    tasks = (
        db.query(Task)
        .filter(
            Task.user_id == user.id,
            Task.scheduled_date == target_date,
            Task.status != "completed",
        )
        .all()
    )

    wake_min, sleep_min = _day_bounds(profile, preferences, target_date)
    llm_result = _try_llm_schedule(
        profile=profile,
        preferences=preferences,
        target_date=target_date,
        mode=resolved_mode,
        habits=habits,
        tasks=tasks,
        wake_min=wake_min,
        sleep_min=sleep_min,
    )

    if llm_result is not None:
        blocks, provider, model, tokens_used = llm_result
        summary = f"AI-crafted {resolved_mode} schedule for {profile.full_name or user.email}."
    else:
        blocks, summary = _build_deterministic_schedule(
            user=user,
            profile=profile,
            preferences=preferences,
            target_date=target_date,
            mode=resolved_mode,
            habits=habits,
            tasks=tasks,
        )
        provider = "rule_engine"
        model = "habitflow-planner-v2"
        tokens_used = 0

    total_minutes = sum(b["duration_minutes"] for b in blocks)

    if existing is not None:
        # Replace activities on regeneration
        for old_act in list(existing.activities):
            db.delete(old_act)
        db.flush()
        schedule = existing
        schedule.mode = resolved_mode
        schedule.generated_by = "ai"
        schedule.summary = summary
        schedule.total_planned_minutes = total_minutes
    else:
        schedule = DailySchedule(
            user_id=user.id,
            schedule_date=target_date,
            mode=resolved_mode,
            generated_by="ai",
            summary=summary,
            total_planned_minutes=total_minutes,
        )
        db.add(schedule)
        db.flush()

    for b in blocks:
        db.add(
            ScheduleActivity(
                schedule_id=schedule.id,
                user_id=user.id,
                title=b["title"],
                description=b["description"],
                category=b["category"],
                start_time=b["start_time"],
                end_time=b["end_time"],
                duration_minutes=b["duration_minutes"],
                priority=b["priority"],
                status="pending",
                source=b["source"],
                source_id=b.get("source_id"),
                color=b.get("color") or "#6366f1",
            )
        )

    elapsed_ms = int((time.perf_counter() - start_ts) * 1000)
    db.add(
        AIUsageLog(
            user_id=user.id,
            feature="daily_schedule",
            provider=provider,
            model=model,
            tokens_used=tokens_used,
            latency_ms=elapsed_ms,
            success=True,
        )
    )
    db.commit()
    db.refresh(schedule)
    return schedule


def _seed_personalized_habits(
    db: Session,
    user: User,
    profile: UserProfile,
) -> List[Habit]:
    existing = db.query(Habit).filter(Habit.user_id == user.id).all()
    if existing:
        return existing

    categories = {c.slug: c for c in db.query(HabitCategory).all()}
    wake_min = parse_hhmm(profile.wake_up_time, 7 * 60)
    work_end_min = parse_hhmm(profile.work_end_time, 17 * 60)
    sleep_min = parse_hhmm(profile.sleep_time, 23 * 60)
    interests_lower = " ".join(profile.interests_json or []).lower()

    specs: List[Dict[str, Any]] = [
        {
            "name": "Morning Hydration & Top-3 Plan",
            "slug": "daily-lifestyle",
            "description": f"Start your day at {format_hhmm(wake_min)} with water and clear intentions.",
            "preferred_time": format_hhmm(wake_min + 10),
            "duration_minutes": 15,
        },
        {
            "name": (
                f"Fitness: {profile.fitness_goals[:40]}"
                if profile.fitness_goals
                else ("Energizing Workout" if "fitness" in interests_lower or "health" in interests_lower else "Mindful Walk & Mobility")
            ),
            "slug": "health-and-fitness",
            "description": profile.fitness_goals or "30 minutes of daily movement to boost energy.",
            "preferred_time": format_hhmm(max(wake_min + 35, min(work_end_min + 20, sleep_min - 180))),
            "duration_minutes": 30,
        },
        {
            "name": (
                f"Learn: {profile.learning_goals[:40]}"
                if profile.learning_goals
                else ("Skill Study Session" if ("coding" in interests_lower or "learn" in interests_lower or "reading" in interests_lower) else "Daily Reading & Growth")
            ),
            "slug": "education-and-learning",
            "description": profile.learning_goals or "Focused skill-building and reading block.",
            "preferred_time": format_hhmm(min(work_end_min + 65, sleep_min - 120)),
            "duration_minutes": 30,
        },
        {
            "name": "Evening Reflection & Gratitude",
            "slug": "mental-wellness",
            "description": "Review wins, log mood/energy, and prepare for restful sleep.",
            "preferred_time": format_hhmm(max(wake_min + 60, sleep_min - 40)),
            "duration_minutes": 15,
        },
    ]

    created: List[Habit] = []
    for spec in specs:
        cat = categories.get(spec["slug"])
        habit = Habit(
            user_id=user.id,
            category_id=cat.id if cat else None,
            name=spec["name"][:150],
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
        created.append(habit)

    global_streak = (
        db.query(HabitStreak)
        .filter(HabitStreak.user_id == user.id, HabitStreak.habit_id.is_(None))
        .first()
    )
    if not global_streak:
        db.add(HabitStreak(user_id=user.id, habit_id=None))

    return created


def _seed_onboarding_reminders(
    db: Session,
    user: User,
    preferences: UserPreference,
    habits: List[Habit],
) -> None:
    if db.query(Reminder).filter(Reminder.user_id == user.id).count() > 0:
        return

    channel = (
        "both"
        if (preferences.browser_notifications and preferences.email_notifications)
        else ("email" if preferences.email_notifications else "browser")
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


def generate_onboarding_bundle(
    db: Session,
    user: User,
    profile: UserProfile,
    preferences: UserPreference,
) -> Dict[str, Any]:
    """Called by ai_schedule_hook.run_onboarding_ai_setup after saving onboarding details."""
    habits = _seed_personalized_habits(db, user, profile)
    _seed_onboarding_reminders(db, user, preferences, habits)
    db.flush()

    schedule = generate_daily_schedule(
        db=db,
        user=user,
        target_date=date.today(),
        force_regenerate=True,
    )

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
        db.commit()

    return {
        "schedule": {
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
        },
        "habits": [
            {
                "id": h.id,
                "user_id": h.user_id,
                "category_id": h.category_id,
                "name": h.name,
                "description": h.description,
                "start_date": h.start_date.isoformat(),
                "target_frequency": h.target_frequency,
                "frequency_type": h.frequency_type,
                "preferred_time": h.preferred_time,
                "duration_minutes": h.duration_minutes,
                "reminder_enabled": h.reminder_enabled,
                "reminder_time": h.reminder_time,
                "is_active": h.is_active,
            }
            for h in habits
        ],
    }
