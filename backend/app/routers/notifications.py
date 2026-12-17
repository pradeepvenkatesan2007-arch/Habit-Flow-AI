from datetime import date, datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.notification import Notification, Reminder
from app.models.user import User
from app.schemas.notifications import (
    DispatchDueRequest,
    NotificationOut,
    ReminderCreate,
    ReminderOut,
    ReminderUpdate,
)

router = APIRouter(prefix="/api/notifications", tags=["Notifications & Reminders"])


def _time_to_min(hhmm: str) -> int:
    try:
        h, m = hhmm.strip().split(":", 1)
        return int(h) * 60 + int(m)
    except Exception:
        return 0


@router.get("", response_model=List[NotificationOut])
def list_notifications(
    unread_only: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Notification).filter(Notification.user_id == current_user.id)
    if unread_only:
        q = q.filter(Notification.is_read.is_(False))
    return q.order_by(Notification.created_at.desc()).limit(limit).all()


@router.post("/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(Notification)
        .filter(
            Notification.id == notification_id,
            Notification.user_id == current_user.id,
        )
        .first()
    )
    if not notif:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return notif


@router.post("/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updated = (
        db.query(Notification)
        .filter(
            Notification.user_id == current_user.id,
            Notification.is_read.is_(False),
        )
        .update({"is_read": True})
    )
    db.commit()
    return {"updated_count": updated}


@router.get("/reminders", response_model=List[ReminderOut])
def list_reminders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Reminder)
        .filter(Reminder.user_id == current_user.id)
        .order_by(Reminder.trigger_time.asc())
        .all()
    )


@router.post("/reminders", response_model=ReminderOut, status_code=status.HTTP_201_CREATED)
def create_reminder(
    payload: ReminderCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reminder = Reminder(
        user_id=current_user.id,
        **payload.model_dump(),
    )
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder


@router.put("/reminders/{reminder_id}", response_model=ReminderOut)
def update_reminder(
    reminder_id: str,
    payload: ReminderUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reminder = (
        db.query(Reminder)
        .filter(Reminder.id == reminder_id, Reminder.user_id == current_user.id)
        .first()
    )
    if not reminder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reminder not found.",
        )
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(reminder, field, value)
    db.commit()
    db.refresh(reminder)
    return reminder


@router.delete("/reminders/{reminder_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reminder(
    reminder_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reminder = (
        db.query(Reminder)
        .filter(Reminder.id == reminder_id, Reminder.user_id == current_user.id)
        .first()
    )
    if not reminder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reminder not found.",
        )
    db.delete(reminder)
    db.commit()
    return None


@router.post("/dispatch-due")
def dispatch_due_notifications(
    payload: Optional[DispatchDueRequest] = Body(default=None),
    force: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    today_start = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)
    weekday = date.today().weekday()

    effective_force = force or (payload.force if payload else False)
    time_str = (
        payload.current_time
        if payload and payload.current_time
        else now.strftime("%H:%M")
    )
    now_min = _time_to_min(time_str)

    reminders = (
        db.query(Reminder)
        .filter(Reminder.user_id == current_user.id, Reminder.is_enabled.is_(True))
        .all()
    )

    existing_today_titles = {
        row[0]
        for row in db.query(Notification.title)
        .filter(
            Notification.user_id == current_user.id,
            Notification.created_at >= today_start,
        )
        .all()
    }

    dispatched: List[Notification] = []
    for rem in reminders:
        days = rem.days_of_week_json or [0, 1, 2, 3, 4, 5, 6]
        if not effective_force and weekday not in days:
            continue
        rem_min = _time_to_min(rem.trigger_time)
        if not effective_force and rem_min > now_min:
            continue
        if rem.title in existing_today_titles:
            continue

        notif = Notification(
            user_id=current_user.id,
            title=rem.title,
            message=rem.message or f"Scheduled reminder for {rem.trigger_time}.",
            notification_type=rem.reminder_type,
            action_url="/habits" if rem.related_type == "habit" else "/schedule",
        )
        db.add(notif)
        dispatched.append(notif)
        existing_today_titles.add(rem.title)

    db.commit()
    for n in dispatched:
        db.refresh(n)

    return {
        "dispatched_count": len(dispatched),
        "notifications": [NotificationOut.model_validate(n) for n in dispatched],
    }
