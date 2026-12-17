from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import utcnow
from app.models.habit import Habit
from app.models.schedule import Task
from app.models.user import User
from app.models.wellness import DailyJournal, FocusSession, Goal
from app.schemas.wellness import (
    DailyJournalOut,
    DailyJournalUpdate,
    DailyJournalUpsert,
    FocusSessionCreate,
    FocusSessionOut,
    GoalCreate,
    GoalOut,
    GoalUpdate,
)
from app.services.gamification import FOCUS_SESSION_XP, award_global_xp

router = APIRouter(prefix="/api/wellness", tags=["Wellness: Goals, Journals & Focus"])


# ---------------------------------------------------------------------------
# Goals CRUD
# ---------------------------------------------------------------------------

@router.get("/goals", response_model=List[GoalOut])
def list_goals(
    term: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Goal).filter(Goal.user_id == current_user.id)
    if term:
        q = q.filter(Goal.term == term)
    if status_filter:
        q = q.filter(Goal.status == status_filter)
    return q.order_by(Goal.created_at.desc()).all()


@router.post("/goals", response_model=GoalOut, status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: GoalCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal_status = payload.status
    if payload.progress_percent == 100 and payload.status == "active":
        goal_status = "completed"
    goal = Goal(
        user_id=current_user.id,
        title=payload.title.strip(),
        description=payload.description,
        term=payload.term,
        category=payload.category or "Personal Development",
        target_date=payload.target_date,
        progress_percent=payload.progress_percent,
        status=goal_status,
        milestones_json=payload.milestones_json,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return goal


@router.put("/goals/{goal_id}", response_model=GoalOut)
def update_goal(
    goal_id: str,
    payload: GoalUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = (
        db.query(Goal)
        .filter(Goal.id == goal_id, Goal.user_id == current_user.id)
        .first()
    )
    if not goal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "title" and value is not None:
            value = value.strip()
        setattr(goal, field, value)

    if updates.get("progress_percent") == 100 and "status" not in updates:
        goal.status = "completed"

    db.commit()
    db.refresh(goal)
    return goal


@router.delete("/goals/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(
    goal_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = (
        db.query(Goal)
        .filter(Goal.id == goal_id, Goal.user_id == current_user.id)
        .first()
    )
    if not goal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found.")
    db.delete(goal)
    db.commit()
    return None


# ---------------------------------------------------------------------------
# Daily Journals Upsert / List
# ---------------------------------------------------------------------------

@router.get("/journals", response_model=List[DailyJournalOut])
def list_journals(
    start: Optional[date] = Query(default=None),
    end: Optional[date] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(DailyJournal).filter(DailyJournal.user_id == current_user.id)
    if start:
        q = q.filter(DailyJournal.journal_date >= start)
    if end:
        q = q.filter(DailyJournal.journal_date <= end)
    return q.order_by(DailyJournal.journal_date.desc()).all()


@router.post("/journals", response_model=DailyJournalOut)
def upsert_journal(
    payload: DailyJournalUpsert,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(DailyJournal)
        .filter(
            DailyJournal.user_id == current_user.id,
            DailyJournal.journal_date == payload.journal_date,
        )
        .first()
    )
    if existing:
        updates = payload.model_dump(exclude_unset=True, exclude={"journal_date"})
        for field, value in updates.items():
            setattr(existing, field, value)
        db.commit()
        db.refresh(existing)
        response.status_code = status.HTTP_200_OK
        return existing

    journal = DailyJournal(
        user_id=current_user.id,
        journal_date=payload.journal_date,
        mood_score=payload.mood_score,
        energy_score=payload.energy_score,
        gratitude=payload.gratitude,
        reflection=payload.reflection,
        wins=payload.wins,
        challenges=payload.challenges,
    )
    db.add(journal)
    db.commit()
    db.refresh(journal)
    response.status_code = status.HTTP_201_CREATED
    return journal


@router.put("/journals/{journal_id}", response_model=DailyJournalOut)
def update_journal(
    journal_id: str,
    payload: DailyJournalUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    journal = (
        db.query(DailyJournal)
        .filter(DailyJournal.id == journal_id, DailyJournal.user_id == current_user.id)
        .first()
    )
    if not journal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Journal entry not found.")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(journal, field, value)
    db.commit()
    db.refresh(journal)
    return journal


@router.delete("/journals/{journal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_journal(
    journal_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    journal = (
        db.query(DailyJournal)
        .filter(DailyJournal.id == journal_id, DailyJournal.user_id == current_user.id)
        .first()
    )
    if not journal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Journal entry not found.")
    db.delete(journal)
    db.commit()
    return None


# ---------------------------------------------------------------------------
# Focus Sessions List / Create
# ---------------------------------------------------------------------------

@router.get("/focus-sessions", response_model=List[FocusSessionOut])
def list_focus_sessions(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(FocusSession)
        .filter(FocusSession.user_id == current_user.id)
        .order_by(FocusSession.started_at.desc())
        .limit(limit)
        .all()
    )


@router.post("/focus-sessions", response_model=FocusSessionOut, status_code=status.HTTP_201_CREATED)
def create_focus_session(
    payload: FocusSessionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.related_task_id:
        task = (
            db.query(Task)
            .filter(Task.id == payload.related_task_id, Task.user_id == current_user.id)
            .first()
        )
        if not task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Related task not found.")

    if payload.related_habit_id:
        habit = (
            db.query(Habit)
            .filter(Habit.id == payload.related_habit_id, Habit.user_id == current_user.id)
            .first()
        )
        if not habit:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Related habit not found.")

    now = utcnow()
    session_obj = FocusSession(
        user_id=current_user.id,
        title=payload.title.strip(),
        duration_minutes=payload.duration_minutes,
        session_type=payload.session_type,
        related_task_id=payload.related_task_id,
        related_habit_id=payload.related_habit_id,
        status=payload.status,
        started_at=payload.started_at or now,
        ended_at=payload.ended_at or now,
    )
    db.add(session_obj)

    if payload.status == "completed" and payload.session_type != "break":
        award_global_xp(db, current_user.id, FOCUS_SESSION_XP)

    db.commit()
    db.refresh(session_obj)
    return session_obj
