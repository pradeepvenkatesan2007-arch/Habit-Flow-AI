from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.schedule import DailySchedule, ScheduleActivity
from app.models.user import User, UserPreference
from app.schemas.schedules import (
    ScheduleActivityCreate,
    ScheduleActivityOut,
    ScheduleActivityUpdate,
    ScheduleGenerateRequest,
    ScheduleOut,
    ScheduleRangeOut,
)
from app.services.ai_schedule import (
    compute_duration,
    compute_end_time,
    find_conflicts,
    find_free_slots,
    find_schedule_internal_conflicts,
    generate_daily_schedule,
    is_valid_hhmm,
    parse_hhmm,
)

router = APIRouter(prefix="/api/schedules", tags=["Schedules & Calendar"])


def _recalc_total_minutes(schedule: DailySchedule) -> None:
    schedule.total_planned_minutes = sum(
        act.duration_minutes for act in schedule.activities if act.status != "cancelled"
    )


def _serialize_schedule_out(db: Session, user: User, schedule: DailySchedule) -> ScheduleOut:
    free_slots = find_free_slots(db, user, schedule.schedule_date, min_minutes=15, schedule=schedule)
    conflicts = find_schedule_internal_conflicts(schedule.activities)
    activities_sorted = sorted(schedule.activities, key=lambda a: parse_hhmm(a.start_time, 0))
    return ScheduleOut(
        id=schedule.id,
        user_id=schedule.user_id,
        schedule_date=schedule.schedule_date,
        mode=schedule.mode,
        generated_by=schedule.generated_by,
        summary=schedule.summary,
        total_planned_minutes=schedule.total_planned_minutes,
        created_at=schedule.created_at,
        updated_at=schedule.updated_at,
        activities=[ScheduleActivityOut.model_validate(a) for a in activities_sorted],
        free_slots=free_slots,
        conflicts=conflicts,
        has_conflicts=len(conflicts) > 0,
    )


def _get_or_create_manual_schedule(db: Session, user: User, target_date: date) -> DailySchedule:
    schedule = (
        db.query(DailySchedule)
        .filter(DailySchedule.user_id == user.id, DailySchedule.schedule_date == target_date)
        .first()
    )
    if schedule:
        return schedule

    prefs = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if prefs and prefs.vacation_mode:
        mode = "vacation"
    elif target_date.weekday() >= 5:
        mode = "weekend"
    else:
        mode = "weekday"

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


def _serialize_conflict_item(act: ScheduleActivity) -> dict:
    return {
        "id": act.id,
        "title": act.title,
        "start_time": act.start_time,
        "end_time": act.end_time,
        "category": act.category,
        "priority": act.priority,
    }


@router.get("/today", response_model=ScheduleOut)
def get_today_schedule(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    schedule = generate_daily_schedule(db, current_user, date.today(), force_regenerate=False)
    return _serialize_schedule_out(db, current_user, schedule)


@router.get("/range", response_model=ScheduleRangeOut)
def get_schedules_range(
    start: Optional[date] = Query(default=None),
    end: Optional[date] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start_date = start or date.today()
    end_date = end or (start_date + timedelta(days=6))
    if end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Query parameter 'end' must be on or after 'start'.",
        )
    if (end_date - start_date).days > 62:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Date range cannot exceed 62 days.",
        )

    rows = (
        db.query(DailySchedule)
        .filter(
            DailySchedule.user_id == current_user.id,
            DailySchedule.schedule_date >= start_date,
            DailySchedule.schedule_date <= end_date,
        )
        .order_by(DailySchedule.schedule_date.asc())
        .all()
    )
    return ScheduleRangeOut(
        start=start_date,
        end=end_date,
        schedules=[_serialize_schedule_out(db, current_user, s) for s in rows],
    )


@router.get("/free-slots")
def get_free_slots(
    target_date: date = Query(default_factory=date.today, alias="date"),
    min_minutes: int = Query(default=30, ge=5, le=720),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    slots = find_free_slots(db, current_user, target_date, min_minutes=min_minutes)
    return {
        "date": target_date.isoformat(),
        "min_minutes": min_minutes,
        "free_slots": slots,
    }


@router.post("/generate", response_model=ScheduleOut)
def generate_schedule(
    payload: Optional[ScheduleGenerateRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = payload or ScheduleGenerateRequest()
    schedule = generate_daily_schedule(
        db=db,
        user=current_user,
        target_date=req.target_date,
        mode=req.mode,
        force_regenerate=req.force_regenerate,
    )
    return _serialize_schedule_out(db, current_user, schedule)


@router.post("/activities", response_model=ScheduleActivityOut, status_code=status.HTTP_201_CREATED)
def create_activity(
    payload: ScheduleActivityCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not is_valid_hhmm(payload.start_time):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid start_time format. Use HH:MM (24-hour).",
        )

    if payload.end_time is not None:
        if not is_valid_hhmm(payload.end_time):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid end_time format. Use HH:MM (24-hour).",
            )
        end_time = payload.end_time
        duration = compute_duration(payload.start_time, end_time)
    else:
        duration = payload.duration_minutes or 30
        end_time = compute_end_time(payload.start_time, duration)
        duration = compute_duration(payload.start_time, end_time)

    if duration <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_time must be after start_time.",
        )

    schedule = _get_or_create_manual_schedule(db, current_user, payload.schedule_date)

    conflicts = find_conflicts(schedule.activities, payload.start_time, end_time)
    if conflicts and not payload.allow_overlap:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={
                "detail": "Time slot conflicts with existing scheduled activity.",
                "conflicts": [_serialize_conflict_item(c) for c in conflicts],
            },
        )

    activity = ScheduleActivity(
        schedule_id=schedule.id,
        user_id=current_user.id,
        title=payload.title.strip(),
        description=payload.description,
        category=payload.category or "General",
        start_time=payload.start_time,
        end_time=end_time,
        duration_minutes=duration,
        is_recurring=payload.is_recurring,
        recurrence_rule=payload.recurrence_rule,
        priority=payload.priority,
        status=payload.status,
        source=payload.source,
        source_id=payload.source_id,
        color=payload.color or "#6366f1",
    )
    db.add(activity)
    db.flush()
    db.refresh(schedule)
    _recalc_total_minutes(schedule)
    db.commit()
    db.refresh(activity)
    return activity


@router.put("/activities/{activity_id}", response_model=ScheduleActivityOut)
def update_activity(
    activity_id: str,
    payload: ScheduleActivityUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    activity = (
        db.query(ScheduleActivity)
        .filter(
            ScheduleActivity.id == activity_id,
            ScheduleActivity.user_id == current_user.id,
        )
        .first()
    )
    if not activity:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Schedule activity not found.",
        )

    old_schedule = db.query(DailySchedule).filter(DailySchedule.id == activity.schedule_id).first()
    target_schedule = old_schedule
    if payload.schedule_date is not None and old_schedule and payload.schedule_date != old_schedule.schedule_date:
        target_schedule = _get_or_create_manual_schedule(db, current_user, payload.schedule_date)

    new_start = payload.start_time if payload.start_time is not None else activity.start_time
    if not is_valid_hhmm(new_start):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid start_time format. Use HH:MM (24-hour).",
        )

    if payload.end_time is not None:
        if not is_valid_hhmm(payload.end_time):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid end_time format. Use HH:MM (24-hour).",
            )
        new_end = payload.end_time
        new_duration = compute_duration(new_start, new_end)
    elif payload.duration_minutes is not None:
        new_duration = payload.duration_minutes
        new_end = compute_end_time(new_start, new_duration)
        new_duration = compute_duration(new_start, new_end)
    elif payload.start_time is not None:
        new_duration = activity.duration_minutes
        new_end = compute_end_time(new_start, new_duration)
        new_duration = compute_duration(new_start, new_end)
    else:
        new_end = activity.end_time
        new_duration = activity.duration_minutes

    if new_duration <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_time must be after start_time.",
        )

    new_status = payload.status if payload.status is not None else activity.status
    if new_status != "cancelled" and target_schedule is not None:
        conflicts = find_conflicts(
            target_schedule.activities,
            new_start,
            new_end,
            exclude_activity_id=activity.id,
        )
        if conflicts and not payload.allow_overlap:
            return JSONResponse(
                status_code=status.HTTP_409_CONFLICT,
                content={
                    "detail": "Rescheduled time slot conflicts with existing activity.",
                    "conflicts": [_serialize_conflict_item(c) for c in conflicts],
                },
            )

    if target_schedule is not None and target_schedule.id != activity.schedule_id:
        activity.schedule_id = target_schedule.id

    activity.start_time = new_start
    activity.end_time = new_end
    activity.duration_minutes = new_duration

    updates = payload.model_dump(
        exclude_unset=True,
        exclude={"schedule_date", "start_time", "end_time", "duration_minutes", "allow_overlap"},
    )
    for field, value in updates.items():
        if field == "title" and value is not None:
            value = value.strip()
        setattr(activity, field, value)

    db.flush()
    if old_schedule:
        db.refresh(old_schedule)
        _recalc_total_minutes(old_schedule)
    if target_schedule and target_schedule is not old_schedule:
        db.refresh(target_schedule)
        _recalc_total_minutes(target_schedule)

    db.commit()
    db.refresh(activity)
    return activity


@router.delete("/activities/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_activity(
    activity_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    activity = (
        db.query(ScheduleActivity)
        .filter(
            ScheduleActivity.id == activity_id,
            ScheduleActivity.user_id == current_user.id,
        )
        .first()
    )
    if not activity:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Schedule activity not found.",
        )

    schedule = db.query(DailySchedule).filter(DailySchedule.id == activity.schedule_id).first()
    db.delete(activity)
    db.flush()
    if schedule:
        db.refresh(schedule)
        _recalc_total_minutes(schedule)
    db.commit()
    return None
