from datetime import date, datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import utcnow
from app.models.schedule import DailySchedule, ScheduleActivity, Task
from app.models.user import User, UserPreference
from app.schemas.schedules import ScheduleActivityOut
from app.schemas.tasks import (
    RescheduleSuggestionOut,
    TaskCreate,
    TaskOut,
    TaskRescheduleApplyRequest,
    TaskUpdate,
)
from app.services.ai_schedule import (
    compute_duration,
    compute_end_time,
    find_conflicts,
    find_free_slots,
    format_hhmm,
    is_valid_hhmm,
    parse_hhmm,
)
from app.services.gamification import (
    TASK_COMPLETION_XP,
    award_global_xp,
    get_or_create_global_streak,
)

router = APIRouter(prefix="/api/tasks", tags=["Tasks & Smart Rescheduler"])


def _priority_rank(priority: str) -> int:
    return {"high": 0, "medium": 1, "low": 2}.get(priority, 1)


def _is_overdue_or_unscheduled(task: Task, today: date, now_utc: datetime) -> Optional[str]:
    if task.status == "completed":
        return None
    if task.scheduled_date is not None and task.scheduled_date < today:
        return f"Overdue from {task.scheduled_date.isoformat()}"
    if task.deadline is not None:
        dl = task.deadline
        if dl.tzinfo is None:
            dl = dl.replace(tzinfo=timezone.utc)
        if dl < now_utc:
            return "Past deadline"
    if task.scheduled_date is None:
        return "Unscheduled task"
    return None


def _get_or_create_schedule_for_task(db: Session, user: User, target_date: date) -> DailySchedule:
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
        generated_by="manual",
        summary=f"Schedule for {target_date.isoformat()}",
        total_planned_minutes=0,
    )
    db.add(schedule)
    db.flush()
    return schedule


@router.get("/reschedule-suggestions")
def get_reschedule_suggestions(
    target_date: date = Query(default_factory=date.today, alias="date"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    now_utc = utcnow()
    tasks = (
        db.query(Task)
        .filter(Task.user_id == current_user.id, Task.status != "completed")
        .all()
    )

    candidates = []
    for t in tasks:
        reason = _is_overdue_or_unscheduled(t, today, now_utc)
        if reason:
            candidates.append((t, reason))

    candidates.sort(key=lambda item: (_priority_rank(item[0].priority), item[0].created_at))

    raw_slots = find_free_slots(db, current_user, target_date, min_minutes=15)
    # Track remaining mutable windows [start_min, end_min]
    windows = [
        [parse_hhmm(s["start_time"], 0), parse_hhmm(s["end_time"], 0)]
        for s in raw_slots
    ]

    suggestions: List[RescheduleSuggestionOut] = []
    for task, reason in candidates:
        needed = max(15, min(task.estimated_minutes or 30, 180))
        chosen_slot = None
        for win in windows:
            avail = win[1] - win[0]
            if avail >= needed:
                s_min = win[0]
                e_min = s_min + needed
                win[0] = e_min + 5  # leave a 5-min buffer
                chosen_slot = (s_min, e_min)
                break
        # Fallback to any window >= 15 mins if exact needed wasn't available
        if chosen_slot is None:
            for win in windows:
                avail = win[1] - win[0]
                if avail >= 15:
                    s_min = win[0]
                    e_min = min(win[1], s_min + needed)
                    win[0] = e_min + 5
                    chosen_slot = (s_min, e_min)
                    break

        if chosen_slot is not None:
            suggestions.append(
                RescheduleSuggestionOut(
                    task=TaskOut.model_validate(task),
                    suggested_date=target_date,
                    start_time=format_hhmm(chosen_slot[0]),
                    end_time=format_hhmm(chosen_slot[1]),
                    duration_minutes=chosen_slot[1] - chosen_slot[0],
                    reason=reason,
                )
            )

    return {
        "date": target_date.isoformat(),
        "suggestions": [s.model_dump() for s in suggestions],
        "free_slots": raw_slots,
    }


@router.get("", response_model=List[TaskOut])
def list_tasks(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    target_date: Optional[date] = Query(default=None, alias="date"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Task).filter(Task.user_id == current_user.id)
    if status_filter:
        q = q.filter(Task.status == status_filter)
    if priority:
        q = q.filter(Task.priority == priority)
    if target_date:
        q = q.filter(Task.scheduled_date == target_date)
    tasks = q.order_by(Task.created_at.desc()).all()
    tasks.sort(key=lambda t: (_priority_rank(t.priority), t.scheduled_date or date.max))
    return tasks


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    end_time = payload.end_time
    if payload.start_time and not end_time:
        if not is_valid_hhmm(payload.start_time):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid start_time format. Use HH:MM (24-hour).",
            )
        end_time = compute_end_time(payload.start_time, payload.estimated_minutes)

    task = Task(
        user_id=current_user.id,
        title=payload.title.strip(),
        description=payload.description,
        category=payload.category or "General",
        priority=payload.priority,
        deadline=payload.deadline,
        scheduled_date=payload.scheduled_date,
        start_time=payload.start_time,
        end_time=end_time,
        estimated_minutes=payload.estimated_minutes,
        status="pending",
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


@router.put("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: str,
    payload: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = (
        db.query(Task)
        .filter(Task.id == task_id, Task.user_id == current_user.id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "title" and value is not None:
            value = value.strip()
        setattr(task, field, value)

    if updates.get("status") == "completed" and task.completed_at is None:
        task.completed_at = utcnow()
    elif updates.get("status") in ("pending", "rescheduled"):
        task.completed_at = None

    db.commit()
    db.refresh(task)
    return task


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = (
        db.query(Task)
        .filter(Task.id == task_id, Task.user_id == current_user.id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    db.delete(task)
    db.commit()
    return None


@router.post("/{task_id}/complete")
def complete_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = (
        db.query(Task)
        .filter(Task.id == task_id, Task.user_id == current_user.id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

    xp_earned = 0
    if task.status != "completed":
        task.status = "completed"
        task.completed_at = utcnow()
        xp_earned = TASK_COMPLETION_XP
        award_global_xp(db, current_user.id, xp_earned)

        linked_acts = (
            db.query(ScheduleActivity)
            .filter(
                ScheduleActivity.user_id == current_user.id,
                ScheduleActivity.source == "task",
                ScheduleActivity.source_id == task.id,
            )
            .all()
        )
        for act in linked_acts:
            act.status = "completed"

    global_streak = get_or_create_global_streak(db, current_user.id)
    db.commit()
    db.refresh(task)
    db.refresh(global_streak)

    return {
        "task": TaskOut.model_validate(task),
        "xp_earned": xp_earned,
        "total_xp": global_streak.xp_points,
        "level": global_streak.level,
    }


@router.post("/{task_id}/apply-reschedule")
def apply_task_reschedule(
    task_id: str,
    payload: TaskRescheduleApplyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = (
        db.query(Task)
        .filter(Task.id == task_id, Task.user_id == current_user.id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

    if not is_valid_hhmm(payload.start_time):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid start_time format. Use HH:MM (24-hour).",
        )

    if payload.end_time:
        if not is_valid_hhmm(payload.end_time):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid end_time format. Use HH:MM (24-hour).",
            )
        end_time = payload.end_time
        duration = compute_duration(payload.start_time, end_time)
    else:
        duration = max(15, task.estimated_minutes or 30)
        end_time = compute_end_time(payload.start_time, duration)
        duration = compute_duration(payload.start_time, end_time)

    if duration <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_time must be after start_time.",
        )

    created_or_updated_activity: Optional[ScheduleActivity] = None
    if payload.add_to_schedule:
        schedule = _get_or_create_schedule_for_task(db, current_user, payload.target_date)
        existing_act = (
            db.query(ScheduleActivity)
            .filter(
                ScheduleActivity.schedule_id == schedule.id,
                ScheduleActivity.user_id == current_user.id,
                ScheduleActivity.source == "task",
                ScheduleActivity.source_id == task.id,
            )
            .first()
        )
        conflicts = find_conflicts(
            schedule.activities,
            payload.start_time,
            end_time,
            exclude_activity_id=existing_act.id if existing_act else None,
        )
        if conflicts and not payload.allow_overlap:
            return JSONResponse(
                status_code=status.HTTP_409_CONFLICT,
                content={
                    "detail": "Selected reschedule slot conflicts with an existing schedule activity.",
                    "conflicts": [
                        {
                            "id": c.id,
                            "title": c.title,
                            "start_time": c.start_time,
                            "end_time": c.end_time,
                        }
                        for c in conflicts
                    ],
                },
            )

        if existing_act:
            existing_act.start_time = payload.start_time
            existing_act.end_time = end_time
            existing_act.duration_minutes = duration
            existing_act.status = "pending"
            created_or_updated_activity = existing_act
        else:
            created_or_updated_activity = ScheduleActivity(
                schedule_id=schedule.id,
                user_id=current_user.id,
                title=f"Task: {task.title}",
                description=task.description or "Rescheduled task focus block.",
                category=task.category or "Productivity",
                start_time=payload.start_time,
                end_time=end_time,
                duration_minutes=duration,
                priority=task.priority,
                status="pending",
                source="task",
                source_id=task.id,
                color="#0ea5e9",
            )
            db.add(created_or_updated_activity)

        db.flush()
        db.refresh(schedule)
        schedule.total_planned_minutes = sum(
            a.duration_minutes for a in schedule.activities if a.status != "cancelled"
        )

    task.scheduled_date = payload.target_date
    task.start_time = payload.start_time
    task.end_time = end_time
    task.status = "rescheduled"

    db.commit()
    db.refresh(task)
    if created_or_updated_activity is not None:
        db.refresh(created_or_updated_activity)

    return {
        "task": TaskOut.model_validate(task),
        "activity": (
            ScheduleActivityOut.model_validate(created_or_updated_activity)
            if created_or_updated_activity is not None
            else None
        ),
    }
