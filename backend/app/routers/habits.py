from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.habit import Habit, HabitCategory, HabitCompletion, HabitStreak
from app.models.notification import Reminder
from app.models.user import User
from app.schemas.habits import (
    GamificationOut,
    HabitCategoryOut,
    HabitCompleteRequest,
    HabitCompletionOut,
    HabitCreate,
    HabitOut,
    HabitUpdate,
)
from app.services.gamification import (
    build_gamification_summary,
    get_or_create_global_streak,
    get_or_create_habit_streak,
    recalculate_streaks,
    record_habit_check_in,
)

router = APIRouter(prefix="/api/habits", tags=["Habits & Gamification"])


def _serialize_habit(
    db: Session,
    habit: Habit,
    today_completion: Optional[HabitCompletion] = None,
    streak: Optional[HabitStreak] = None,
) -> HabitOut:
    if today_completion is None:
        today_completion = (
            db.query(HabitCompletion)
            .filter(
                HabitCompletion.habit_id == habit.id,
                HabitCompletion.completed_date == date.today(),
            )
            .first()
        )
    if streak is None:
        streak = (
            db.query(HabitStreak)
            .filter(HabitStreak.user_id == habit.user_id, HabitStreak.habit_id == habit.id)
            .first()
        )

    today_status = today_completion.status if today_completion else None
    return HabitOut(
        id=habit.id,
        user_id=habit.user_id,
        category_id=habit.category_id,
        category=HabitCategoryOut.model_validate(habit.category) if habit.category else None,
        name=habit.name,
        description=habit.description,
        start_date=habit.start_date,
        target_frequency=habit.target_frequency,
        frequency_type=habit.frequency_type,
        custom_days_json=habit.custom_days_json or [],
        preferred_time=habit.preferred_time,
        duration_minutes=habit.duration_minutes,
        reminder_enabled=habit.reminder_enabled,
        reminder_time=habit.reminder_time,
        is_active=habit.is_active,
        created_at=habit.created_at,
        updated_at=habit.updated_at,
        completed_today=(today_status == "completed"),
        today_status=today_status,
        current_streak=streak.current_streak if streak else 0,
        longest_streak=streak.longest_streak if streak else 0,
        total_completions=streak.total_completions if streak else 0,
    )


@router.get("/categories", response_model=List[HabitCategoryOut])
def list_habit_categories(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(HabitCategory).order_by(HabitCategory.name.asc()).all()


@router.get("/gamification", response_model=GamificationOut)
def get_gamification_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return build_gamification_summary(db, current_user.id)


@router.get("", response_model=List[HabitOut])
def list_habits(
    active_only: bool = Query(default=False),
    category_id: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Habit).filter(Habit.user_id == current_user.id)
    if active_only:
        q = q.filter(Habit.is_active.is_(True))
    if category_id:
        q = q.filter(Habit.category_id == category_id)
    habits = q.order_by(Habit.created_at.asc()).all()

    today = date.today()
    completions = (
        db.query(HabitCompletion)
        .filter(HabitCompletion.user_id == current_user.id, HabitCompletion.completed_date == today)
        .all()
    )
    comp_map = {c.habit_id: c for c in completions}

    streaks = (
        db.query(HabitStreak)
        .filter(HabitStreak.user_id == current_user.id, HabitStreak.habit_id.isnot(None))
        .all()
    )
    streak_map = {s.habit_id: s for s in streaks}

    return [
        _serialize_habit(db, h, comp_map.get(h.id), streak_map.get(h.id))
        for h in habits
    ]


@router.post("", response_model=HabitOut, status_code=status.HTTP_201_CREATED)
def create_habit(
    payload: HabitCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.category_id:
        cat = db.query(HabitCategory).filter(HabitCategory.id == payload.category_id).first()
        if not cat:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Habit category not found.",
            )

    habit = Habit(
        user_id=current_user.id,
        category_id=payload.category_id,
        name=payload.name.strip(),
        description=payload.description,
        start_date=payload.start_date,
        target_frequency=payload.target_frequency,
        frequency_type=payload.frequency_type,
        custom_days_json=payload.custom_days_json,
        preferred_time=payload.preferred_time,
        duration_minutes=payload.duration_minutes,
        reminder_enabled=payload.reminder_enabled,
        reminder_time=payload.reminder_time or payload.preferred_time,
        is_active=payload.is_active,
    )
    db.add(habit)
    db.flush()

    streak = get_or_create_habit_streak(db, current_user.id, habit.id)
    get_or_create_global_streak(db, current_user.id)

    if habit.reminder_enabled and habit.reminder_time:
        db.add(
            Reminder(
                user_id=current_user.id,
                title=f"Habit Reminder: {habit.name}",
                message=habit.description or f"Time for your habit: {habit.name}",
                reminder_type="habit",
                trigger_time=habit.reminder_time,
                channel="browser",
                is_enabled=True,
                related_type="habit",
                related_id=habit.id,
            )
        )

    db.commit()
    db.refresh(habit)
    db.refresh(streak)
    return _serialize_habit(db, habit, None, streak)


@router.put("/{habit_id}", response_model=HabitOut)
def update_habit(
    habit_id: str,
    payload: HabitUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    habit = (
        db.query(Habit)
        .filter(Habit.id == habit_id, Habit.user_id == current_user.id)
        .first()
    )
    if not habit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Habit not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "category_id" in updates and updates["category_id"] is not None:
        cat = db.query(HabitCategory).filter(HabitCategory.id == updates["category_id"]).first()
        if not cat:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Habit category not found.",
            )

    for field, value in updates.items():
        if field == "name" and value is not None:
            value = value.strip()
        setattr(habit, field, value)

    db.commit()
    db.refresh(habit)
    return _serialize_habit(db, habit)


@router.delete("/{habit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_habit(
    habit_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    habit = (
        db.query(Habit)
        .filter(Habit.id == habit_id, Habit.user_id == current_user.id)
        .first()
    )
    if not habit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Habit not found.")

    db.delete(habit)
    db.flush()
    recalculate_streaks(db, current_user.id)
    db.commit()
    return None


@router.post("/{habit_id}/complete")
def complete_habit(
    habit_id: str,
    payload: Optional[HabitCompleteRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    habit = (
        db.query(Habit)
        .filter(Habit.id == habit_id, Habit.user_id == current_user.id)
        .first()
    )
    if not habit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Habit not found.")

    req = payload or HabitCompleteRequest()
    result = record_habit_check_in(
        db=db,
        user=current_user,
        habit=habit,
        target_date=req.completed_date,
        status_val=req.status,
        duration_actual_minutes=req.duration_actual_minutes,
        notes=req.notes,
    )
    db.refresh(habit)
    return {
        "habit": _serialize_habit(db, habit),
        "completion": HabitCompletionOut.model_validate(result["completion"]),
        "xp_earned": result["xp_earned"],
        "newly_unlocked_badges": result["newly_unlocked_badges"],
        "gamification": result["gamification"],
    }
