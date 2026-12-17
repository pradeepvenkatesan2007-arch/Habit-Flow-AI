import json
import re
import time
from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import utcnow
from app.models.ai import AIRecommendation, AIUsageLog
from app.models.habit import Habit, HabitCategory, HabitCompletion, HabitStreak
from app.models.schedule import DailySchedule, ScheduleActivity, Task
from app.models.user import User, UserPreference, UserProfile
from app.models.wellness import Goal
from app.services.ai_schedule import (
    compute_duration,
    compute_end_time,
    find_conflicts,
    find_free_slots,
    format_hhmm,
    is_valid_hhmm,
    parse_hhmm,
)


def _gather_user_context(db: Session, user: User, target_date: date) -> Dict[str, Any]:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    prefs = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    schedule = (
        db.query(DailySchedule)
        .filter(DailySchedule.user_id == user.id, DailySchedule.schedule_date == target_date)
        .first()
    )
    free_slots = find_free_slots(db, user, target_date, min_minutes=20, schedule=schedule)

    habits = (
        db.query(Habit)
        .filter(Habit.user_id == user.id, Habit.is_active.is_(True))
        .all()
    )
    today_completions = (
        db.query(HabitCompletion)
        .filter(HabitCompletion.user_id == user.id, HabitCompletion.completed_date == date.today())
        .all()
    )
    comp_map = {c.habit_id: c.status for c in today_completions}
    completed_habits = [h.name for h in habits if comp_map.get(h.id) == "completed"]
    missed_habits = [h.name for h in habits if comp_map.get(h.id) != "completed"]

    pending_tasks = (
        db.query(Task)
        .filter(Task.user_id == user.id, Task.status != "completed")
        .order_by(Task.created_at.desc())
        .all()
    )
    active_goals = (
        db.query(Goal)
        .filter(Goal.user_id == user.id, Goal.status == "active")
        .all()
    )
    global_streak = (
        db.query(HabitStreak)
        .filter(HabitStreak.user_id == user.id, HabitStreak.habit_id.is_(None))
        .first()
    )

    activities_summary = []
    if schedule:
        for a in sorted(schedule.activities, key=lambda x: parse_hhmm(x.start_time, 0)):
            if a.status != "cancelled":
                activities_summary.append(
                    {
                        "id": a.id,
                        "title": a.title,
                        "start_time": a.start_time,
                        "end_time": a.end_time,
                        "category": a.category,
                        "status": a.status,
                    }
                )

    return {
        "target_date": target_date.isoformat(),
        "user_name": (profile.full_name if profile and profile.full_name else user.email.split("@")[0]),
        "occupation": profile.occupation if profile else "Professional",
        "wake_up_time": profile.wake_up_time if profile else "07:00",
        "sleep_time": profile.sleep_time if profile else "23:00",
        "interests": profile.interests_json if profile else [],
        "fitness_goals": profile.fitness_goals if profile else None,
        "learning_goals": profile.learning_goals if profile else None,
        "short_term_goals": profile.short_term_goals if profile else None,
        "long_term_goals": profile.long_term_goals if profile else None,
        "vacation_mode": prefs.vacation_mode if prefs else False,
        "activities": activities_summary,
        "free_slots": free_slots,
        "active_habits": [h.name for h in habits],
        "completed_habits_today": completed_habits,
        "missed_or_pending_habits_today": missed_habits,
        "pending_tasks": [
            {
                "id": t.id,
                "title": t.title,
                "priority": t.priority,
                "scheduled_date": t.scheduled_date.isoformat() if t.scheduled_date else None,
                "estimated_minutes": t.estimated_minutes,
            }
            for t in pending_tasks
        ],
        "active_goals": [
            {"id": g.id, "title": g.title, "progress_percent": g.progress_percent, "term": g.term}
            for g in active_goals
        ],
        "current_streak": global_streak.current_streak if global_streak else 0,
        "xp_points": global_streak.xp_points if global_streak else 0,
        "level": global_streak.level if global_streak else 1,
    }


def _extract_requested_minutes(msg_lower: str) -> int:
    hr_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b", msg_lower)
    if hr_match:
        return max(30, min(240, int(float(hr_match.group(1)) * 60)))
    min_match = re.search(r"(\d+)\s*(?:minutes?|mins?)\b", msg_lower)
    if min_match:
        return max(15, min(240, int(min_match.group(1))))
    return 60


def _detect_schedule_intent(msg_lower: str) -> bool:
    keywords = (
        "exam",
        "study",
        "schedule",
        "add ",
        "block ",
        "reschedule",
        "move ",
        "shift ",
        "workout",
        "meeting",
        "prepare",
        "revision",
        "focus session",
        "need time",
        "need more",
        "fit in",
        "plan tomorrow",
        "adjust",
    )
    return any(k in msg_lower for k in keywords)


def _pick_slot_for_duration(free_slots: List[Dict[str, Any]], desired_minutes: int) -> Optional[Tuple[str, str, int]]:
    for slot in free_slots:
        if slot["duration_minutes"] >= desired_minutes:
            s_min = parse_hhmm(slot["start_time"], 9 * 60)
            e_min = s_min + desired_minutes
            return format_hhmm(s_min), format_hhmm(e_min), desired_minutes
    # Fallback to largest available slot >= 20 min
    if free_slots:
        best = max(free_slots, key=lambda s: s["duration_minutes"])
        if best["duration_minutes"] >= 20:
            dur = min(desired_minutes, best["duration_minutes"])
            s_min = parse_hhmm(best["start_time"], 9 * 60)
            return format_hhmm(s_min), format_hhmm(s_min + dur), dur
    return None


def _try_llm_chat(
    message: str,
    context: Dict[str, Any],
    action_date: date,
) -> Optional[Tuple[str, Optional[Dict[str, Any]], str, str, int]]:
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

    system_msg = (
        "You are HabitFlow AI Personal Coach. Answer using ONLY the provided user context. "
        "NEVER claim you already edited the schedule; if the user wants schedule or habit changes, "
        "propose them inside 'proposed_changes' so the user can approve them. "
        "Return strict JSON: {\"reply\": string, \"proposed_changes\": null | {\"target_date\": \"YYYY-MM-DD\", "
        "\"title\": string, \"actions\": [{\"action\": \"add_activity\", \"title\": string, "
        "\"description\": string, \"category\": string, \"start_time\": \"HH:MM\", \"end_time\": \"HH:MM\", "
        "\"priority\": \"high\"|\"medium\"|\"low\", \"color\": \"#6366f1\"}]}}."
    )
    payload = {"user_message": message, "action_date": action_date.isoformat(), "context": context}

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
                            {"role": "user", "content": json.dumps(payload)},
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
                        "contents": [{"parts": [{"text": f"{system_msg}\n\n{json.dumps(payload)}"}]}],
                        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.4},
                    },
                )
                resp.raise_for_status()
                body = resp.json()
                raw_text = body["candidates"][0]["content"]["parts"][0]["text"]
                tokens_used = int(body.get("usageMetadata", {}).get("totalTokenCount", 0))

        parsed = json.loads(raw_text)
        reply = str(parsed.get("reply", "")).strip()
        if not reply:
            return None
        proposed = parsed.get("proposed_changes")
        if proposed is not None and not isinstance(proposed, dict):
            proposed = None
        return reply, proposed, provider, model, tokens_used
    except Exception:
        return None


def _build_rule_chat_response(
    db: Session,
    user: User,
    message: str,
    context: Dict[str, Any],
    action_date: date,
) -> Tuple[str, Optional[Dict[str, Any]], str, str]:
    msg_lower = message.lower()
    user_name = context["user_name"]
    free_slots = context["free_slots"]
    missed = context["missed_or_pending_habits_today"]
    pending_tasks = context["pending_tasks"]

    # Schedule-change request -> propose pending recommendation (never auto-mutate!)
    if _detect_schedule_intent(msg_lower):
        action_slots = find_free_slots(db, user, action_date, min_minutes=20)
        desired_min = _extract_requested_minutes(msg_lower)
        picked = _pick_slot_for_duration(action_slots, desired_min)

        if "exam" in msg_lower or "study" in msg_lower or "revision" in msg_lower:
            block_title = "Focused Exam & Study Prep"
            category = "Education and Learning"
            color = "#3b82f6"
            rec_title = f"Add Study Block on {action_date.isoformat()}"
        elif "workout" in msg_lower or "exercise" in msg_lower or "run" in msg_lower or "gym" in msg_lower:
            block_title = "Dedicated Workout Session"
            category = "Health and Fitness"
            color = "#10b981"
            rec_title = f"Add Workout Block on {action_date.isoformat()}"
        else:
            block_title = "AI Focus & Priority Block"
            category = "Productivity"
            color = "#6366f1"
            rec_title = f"Schedule Adjustment for {action_date.isoformat()}"

        if picked:
            s_str, e_str, dur = picked
        else:
            # Default evening fallback window if day is packed
            s_str, e_str, dur = "20:00", format_hhmm(20 * 60 + min(desired_min, 90)), min(desired_min, 90)

        proposed = {
            "target_date": action_date.isoformat(),
            "title": rec_title,
            "actions": [
                {
                    "action": "add_activity",
                    "title": block_title,
                    "description": f"Proposed by HabitFlow AI in response to: {message[:180]}",
                    "category": category,
                    "start_time": s_str,
                    "end_time": e_str,
                    "duration_minutes": dur,
                    "priority": "high",
                    "color": color,
                }
            ],
        }
        reply = (
            f"Hi {user_name}, I checked your {action_date.isoformat()} calendar and found an open "
            f"{dur}-minute window from {s_str} to {e_str}. I've prepared a pending recommendation "
            f"to add '{block_title}' ({s_str}-{e_str}). Nothing on your schedule has been changed yet—"
            f"approve the recommendation whenever you're ready!"
        )
        return reply, proposed, "schedule_adjustment", rec_title

    # Free-time / open slots inquiry
    if "free" in msg_lower or "slot" in msg_lower or "available" in msg_lower or "open" in msg_lower:
        if free_slots:
            slot_str = ", ".join(f"{s['start_time']}-{s['end_time']} ({s['duration_minutes']}m)" for s in free_slots[:4])
            reply = f"You have {len(free_slots)} open slot(s) on {context['target_date']}: {slot_str}."
        else:
            reply = f"Your schedule on {context['target_date']} is currently full."
        return reply, None, "routine_optimization", "Free Time Summary"

    # Habits / streaks inquiry
    if "habit" in msg_lower or "streak" in msg_lower or "miss" in msg_lower:
        completed = context["completed_habits_today"]
        reply = (
            f"You're at Level {context['level']} with {context['xp_points']} XP and a "
            f"{context['current_streak']}-day streak. Today you've completed {len(completed)} habit(s)"
            + (f" ({', '.join(completed[:3])})" if completed else "")
            + (f", and {len(missed)} remaining: {', '.join(missed[:4])}." if missed else " — all active habits done!")
        )
        return reply, None, "routine_optimization", "Habit Progress Check-In"

    # General contextual coaching summary
    top_task = pending_tasks[0]["title"] if pending_tasks else None
    next_slot = f"{free_slots[0]['start_time']}-{free_slots[0]['end_time']}" if free_slots else "none open"
    reply = (
        f"Hi {user_name}! You have {len(context['activities'])} planned blocks on {context['target_date']}, "
        f"{len(missed)} habit(s) left today, and {len(pending_tasks)} pending task(s)"
        + (f" (top priority: '{top_task}')" if top_task else "")
        + f". Next open slot: {next_slot}. Ask me anytime to add a study/workout block or optimize your day!"
    )
    return reply, None, "routine_optimization", "Daily Coaching Brief"


def run_ai_chat(
    db: Session,
    user: User,
    message: str,
    target_date: date,
) -> Dict[str, Any]:
    start_ts = time.perf_counter()
    msg_lower = message.lower()
    action_date = target_date + timedelta(days=1) if "tomorrow" in msg_lower else target_date

    context = _gather_user_context(db, user, target_date)

    llm_res = _try_llm_chat(message, context, action_date)
    if llm_res is not None:
        reply, proposed_changes, provider, model, tokens_used = llm_res
        rec_type = "schedule_adjustment" if proposed_changes else "routine_optimization"
        rec_title = (proposed_changes or {}).get("title", "AI Assistant Recommendation")
    else:
        reply, proposed_changes, rec_type, rec_title = _build_rule_chat_response(
            db, user, message, context, action_date
        )
        provider = "rule_engine"
        model = "habitflow-coach-v1"
        tokens_used = 0

    created_rec: Optional[AIRecommendation] = None
    if proposed_changes and proposed_changes.get("actions"):
        created_rec = AIRecommendation(
            user_id=user.id,
            rec_type=rec_type,
            title=str(rec_title)[:200],
            content=reply,
            proposed_changes_json=proposed_changes,
            status="pending",
        )
        db.add(created_rec)
        db.flush()

    elapsed_ms = int((time.perf_counter() - start_ts) * 1000)
    db.add(
        AIUsageLog(
            user_id=user.id,
            feature="ai_chat",
            provider=provider,
            model=model,
            tokens_used=tokens_used,
            latency_ms=elapsed_ms,
            success=True,
        )
    )
    db.commit()
    if created_rec is not None:
        db.refresh(created_rec)

    pending_recs = (
        db.query(AIRecommendation)
        .filter(AIRecommendation.user_id == user.id, AIRecommendation.status == "pending")
        .order_by(AIRecommendation.created_at.desc())
        .limit(10)
        .all()
    )

    return {
        "reply": reply,
        "recommendation": created_rec,
        "recommendations": pending_recs,
        "proposed_changes": proposed_changes,
        "context_summary": {
            "target_date": context["target_date"],
            "planned_activities_count": len(context["activities"]),
            "free_slots_count": len(context["free_slots"]),
            "pending_tasks_count": len(context["pending_tasks"]),
            "remaining_habits_count": len(context["missed_or_pending_habits_today"]),
        },
    }


def _get_or_create_schedule_for_rec(db: Session, user: User, target_date: date) -> DailySchedule:
    schedule = (
        db.query(DailySchedule)
        .filter(DailySchedule.user_id == user.id, DailySchedule.schedule_date == target_date)
        .first()
    )
    if schedule:
        return schedule
    prefs = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    mode = "vacation" if (prefs and prefs.vacation_mode) else ("weekend" if target_date.weekday() >= 5 else "weekday")
    schedule = DailySchedule(
        user_id=user.id,
        schedule_date=target_date,
        mode=mode,
        generated_by="ai",
        summary=f"Schedule for {target_date.isoformat()}",
        total_planned_minutes=0,
    )
    db.add(schedule)
    db.flush()
    return schedule


def approve_recommendation(
    db: Session,
    user: User,
    rec: AIRecommendation,
    allow_overlap: bool = False,
) -> Tuple[Optional[List[Dict[str, Any]]], List[Dict[str, Any]]]:
    """
    Apply proposed changes in rec.proposed_changes_json.
    Returns (conflicts_if_blocked, applied_changes).
    """
    changes = rec.proposed_changes_json or {}
    actions = changes.get("actions", [])
    default_date_str = changes.get("target_date") or date.today().isoformat()
    try:
        default_date = date.fromisoformat(str(default_date_str))
    except ValueError:
        default_date = date.today()

    applied: List[Dict[str, Any]] = []

    for act_spec in actions:
        if not isinstance(act_spec, dict):
            continue
        action_kind = act_spec.get("action", "add_activity")

        if action_kind == "add_activity":
            act_date_str = act_spec.get("date") or default_date.isoformat()
            try:
                act_date = date.fromisoformat(str(act_date_str))
            except ValueError:
                act_date = default_date

            start_t = str(act_spec.get("start_time", "18:00"))
            end_t = act_spec.get("end_time")
            dur = int(act_spec.get("duration_minutes", 45))
            if not is_valid_hhmm(start_t):
                start_t = "18:00"
            if not end_t or not is_valid_hhmm(str(end_t)):
                end_t = compute_end_time(start_t, dur)
            else:
                end_t = str(end_t)
                dur = compute_duration(start_t, end_t)
            if dur <= 0:
                dur = 45
                end_t = compute_end_time(start_t, dur)

            schedule = _get_or_create_schedule_for_rec(db, user, act_date)
            conflicts = find_conflicts(schedule.activities, start_t, end_t)
            if conflicts and not allow_overlap:
                db.rollback()
                return (
                    [
                        {
                            "id": c.id,
                            "title": c.title,
                            "start_time": c.start_time,
                            "end_time": c.end_time,
                        }
                        for c in conflicts
                    ],
                    [],
                )

            new_act = ScheduleActivity(
                schedule_id=schedule.id,
                user_id=user.id,
                title=str(act_spec.get("title", "AI Recommended Block"))[:200],
                description=act_spec.get("description"),
                category=str(act_spec.get("category", "Productivity"))[:80],
                start_time=start_t,
                end_time=end_t,
                duration_minutes=dur,
                priority=str(act_spec.get("priority", "medium")) if act_spec.get("priority") in ("high", "medium", "low") else "medium",
                status="pending",
                source="ai",
                source_id=rec.id,
                color=str(act_spec.get("color", "#6366f1"))[:30],
            )
            db.add(new_act)
            db.flush()
            db.refresh(schedule)
            schedule.total_planned_minutes = sum(
                a.duration_minutes for a in schedule.activities if a.status != "cancelled"
            )
            applied.append(
                {
                    "action": "add_activity",
                    "activity_id": new_act.id,
                    "title": new_act.title,
                    "date": act_date.isoformat(),
                    "start_time": start_t,
                    "end_time": end_t,
                }
            )

        elif action_kind == "add_habit":
            name = str(act_spec.get("name") or act_spec.get("title") or "New Habit").strip()[:150]
            existing = (
                db.query(Habit)
                .filter(Habit.user_id == user.id, Habit.name == name)
                .first()
            )
            if not existing:
                cat = None
                if act_spec.get("category_slug"):
                    cat = db.query(HabitCategory).filter(HabitCategory.slug == act_spec["category_slug"]).first()
                new_habit = Habit(
                    user_id=user.id,
                    category_id=cat.id if cat else None,
                    name=name,
                    description=act_spec.get("description"),
                    start_date=date.today(),
                    frequency_type="daily",
                    preferred_time=act_spec.get("preferred_time"),
                    duration_minutes=int(act_spec.get("duration_minutes", 20)),
                    reminder_enabled=True,
                    reminder_time=act_spec.get("preferred_time"),
                    is_active=True,
                )
                db.add(new_habit)
                db.flush()
                db.add(HabitStreak(user_id=user.id, habit_id=new_habit.id))
                applied.append({"action": "add_habit", "habit_id": new_habit.id, "name": new_habit.name})

    rec.status = "approved"
    rec.resolved_at = utcnow()
    db.commit()
    db.refresh(rec)
    return None, applied


def suggest_personalized_habits(db: Session, user: User) -> Dict[str, Any]:
    start_ts = time.perf_counter()
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    existing_names = {
        h.name.lower()
        for h in db.query(Habit).filter(Habit.user_id == user.id).all()
    }
    free_slots = find_free_slots(db, user, date.today(), min_minutes=20)
    default_time = free_slots[0]["start_time"] if free_slots else "18:30"

    candidates: List[Dict[str, Any]] = []
    interests_lower = " ".join(profile.interests_json or []).lower() if profile else ""

    if profile and profile.fitness_goals or "fitness" in interests_lower:
        candidates.append(
            {
                "name": "20-Min Mobility & Cardio Burst",
                "description": (profile.fitness_goals if profile and profile.fitness_goals else "Consistent daily movement to boost energy."),
                "category_slug": "health-and-fitness",
                "preferred_time": default_time,
                "duration_minutes": 20,
                "reason": "Aligned with your fitness goals.",
            }
        )
    if profile and profile.learning_goals or "coding" in interests_lower or "reading" in interests_lower:
        candidates.append(
            {
                "name": "25-Min Deep Learning Sprint",
                "description": (profile.learning_goals if profile and profile.learning_goals else "Distraction-free skill growth session."),
                "category_slug": "education-and-learning",
                "preferred_time": free_slots[1]["start_time"] if len(free_slots) > 1 else "19:30",
                "duration_minutes": 25,
                "reason": "Matches your learning goals and interests.",
            }
        )
    candidates.extend(
        [
            {
                "name": "Afternoon Screen-Free Reset",
                "description": "5-minute breathwork and posture reset between work blocks.",
                "category_slug": "mental-wellness",
                "preferred_time": "15:00",
                "duration_minutes": 10,
                "reason": "Prevents afternoon fatigue and protects focus.",
            },
            {
                "name": "10-Min Evening Expense & Budget Check",
                "description": "Review daily spending and reinforce mindful financial habits.",
                "category_slug": "financial-discipline",
                "preferred_time": "20:30",
                "duration_minutes": 10,
                "reason": "Builds steady financial awareness.",
            },
            {
                "name": "Tomorrow Top-3 Shutdown Ritual",
                "description": "Write tomorrow's 3 priorities before closing your workday.",
                "category_slug": "productivity",
                "preferred_time": profile.work_end_time if profile else "17:30",
                "duration_minutes": 10,
                "reason": "Improves morning momentum and reduces decision fatigue.",
            },
        ]
    )

    filtered = [c for c in candidates if c["name"].lower() not in existing_names][:4]
    cat_map = {c.slug: c.id for c in db.query(HabitCategory).all()}
    for item in filtered:
        item["category_id"] = cat_map.get(item["category_slug"])

    rec = None
    if filtered:
        top = filtered[0]
        rec = AIRecommendation(
            user_id=user.id,
            rec_type="new_habit",
            title=f"Suggested Habit: {top['name']}",
            content=f"{top['description']} ({top['reason']})",
            proposed_changes_json={
                "actions": [
                    {
                        "action": "add_habit",
                        "name": top["name"],
                        "description": top["description"],
                        "category_slug": top["category_slug"],
                        "preferred_time": top["preferred_time"],
                        "duration_minutes": top["duration_minutes"],
                    }
                ]
            },
            status="pending",
        )
        db.add(rec)

    elapsed_ms = int((time.perf_counter() - start_ts) * 1000)
    db.add(
        AIUsageLog(
            user_id=user.id,
            feature="suggest_habits",
            provider="rule_engine",
            model="habitflow-coach-v1",
            tokens_used=0,
            latency_ms=elapsed_ms,
            success=True,
        )
    )
    db.commit()
    if rec is not None:
        db.refresh(rec)

    return {"suggestions": filtered, "recommendation": rec}


def generate_weekly_improvement_plan(db: Session, user: User) -> Dict[str, Any]:
    start_ts = time.perf_counter()
    today = date.today()
    week_ago = today - timedelta(days=6)
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()

    habits = db.query(Habit).filter(Habit.user_id == user.id, Habit.is_active.is_(True)).all()
    completions_7d = (
        db.query(HabitCompletion)
        .filter(
            HabitCompletion.user_id == user.id,
            HabitCompletion.status == "completed",
            HabitCompletion.completed_date >= week_ago,
        )
        .count()
    )
    pending_tasks = (
        db.query(Task)
        .filter(Task.user_id == user.id, Task.status != "completed")
        .count()
    )
    goals = db.query(Goal).filter(Goal.user_id == user.id, Goal.status == "active").all()

    possible = max(1, len(habits) * 7)
    adherence = round(min(100.0, (completions_7d / possible) * 100), 1) if habits else 0.0

    day_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    themes = [
        f"Kickstart week with top priority ({profile.short_term_goals[:40] if profile and profile.short_term_goals else 'deep work'})",
        "Protect peak energy blocks & log all core habits",
        "Midweek task triage & overdue backlog cleanup",
        f"Skill growth sprint ({profile.learning_goals[:40] if profile and profile.learning_goals else 'focused learning'})",
        "Wrap weekly deliverables & celebrate habit streaks",
        "Active recovery, fitness & personal interests",
        "Weekly reflection journal & plan next week",
    ]
    daily_themes = [{"day": day_names[i], "focus": themes[i]} for i in range(7)]

    summary = (
        f"Weekly Plan for {profile.full_name if profile and profile.full_name else user.email}: "
        f"Last 7-day habit adherence is {adherence}% ({completions_7d} completions), with "
        f"{pending_tasks} pending task(s) and {len(goals)} active goal(s). "
        f"Focus on anchoring your morning habit first and clearing overdue tasks midweek."
    )

    plan = {
        "summary": summary,
        "adherence_percent_7d": adherence,
        "pending_tasks_count": pending_tasks,
        "active_goals_count": len(goals),
        "focus_areas": [
            "Anchor your highest-priority habit within 30 minutes of waking",
            "Batch pending tasks into afternoon free slots",
            "Log evening journal reflections 4+ times this week",
        ],
        "daily_themes": daily_themes,
    }

    rec = AIRecommendation(
        user_id=user.id,
        rec_type="weekly_plan",
        title=f"AI Weekly Improvement Plan ({today.isoformat()})",
        content=summary,
        proposed_changes_json={"plan": plan, "actions": []},
        status="pending",
    )
    db.add(rec)

    elapsed_ms = int((time.perf_counter() - start_ts) * 1000)
    db.add(
        AIUsageLog(
            user_id=user.id,
            feature="weekly_plan",
            provider="rule_engine",
            model="habitflow-coach-v1",
            tokens_used=0,
            latency_ms=elapsed_ms,
            success=True,
        )
    )
    db.commit()
    db.refresh(rec)

    return {"plan": plan, "recommendation": rec}
