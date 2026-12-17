import re
from collections import Counter
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_admin, get_current_user
from app.core.security import utcnow
from app.models.admin import PlatformAnnouncement, ReportedIssue
from app.models.ai import AIUsageLog
from app.models.habit import Habit, HabitCategory, HabitCompletion
from app.models.schedule import Task
from app.models.user import User
from app.schemas.admin import (
    AdminAIUsageSummary,
    AdminStatsOut,
    AnnouncementCreate,
    AnnouncementOut,
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    IssueCreate,
    IssueOut,
    IssueUpdate,
)

router = APIRouter(tags=["Admin & Platform"])


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return slug or "category"


# ---------------------------------------------------------------------------
# Public & User-Facing Endpoints
# ---------------------------------------------------------------------------

@router.get("/api/announcements", response_model=List[AnnouncementOut])
def get_active_announcements(db: Session = Depends(get_db)):
    now = utcnow()
    rows = (
        db.query(PlatformAnnouncement)
        .filter(PlatformAnnouncement.is_active.is_(True))
        .order_by(PlatformAnnouncement.created_at.desc())
        .all()
    )
    active = []
    for row in rows:
        if row.expires_at is None:
            active.append(row)
        else:
            exp = row.expires_at
            if exp.tzinfo is None:
                from datetime import timezone
                exp = exp.replace(tzinfo=timezone.utc)
            if exp > now:
                active.append(row)
    return active


@router.post("/api/issues", response_model=IssueOut, status_code=status.HTTP_201_CREATED)
def report_issue(
    payload: IssueCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    issue = ReportedIssue(
        user_id=current_user.id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        severity=payload.severity,
        status="open",
    )
    db.add(issue)
    db.commit()
    db.refresh(issue)
    return issue


# ---------------------------------------------------------------------------
# Admin-Only Endpoints (Aggregated telemetry only; NO private schedules/journals)
# ---------------------------------------------------------------------------

@router.get("/api/admin/stats", response_model=AdminStatsOut)
def get_admin_stats(
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "error"

    total_users = db.query(func.count(User.id)).scalar() or 0
    active_users = db.query(func.count(User.id)).filter(User.is_active.is_(True)).scalar() or 0
    onboarded_users = (
        db.query(func.count(User.id)).filter(User.onboarding_completed.is_(True)).scalar() or 0
    )
    total_habits_created = db.query(func.count(Habit.id)).scalar() or 0
    total_habit_completions = db.query(func.count(HabitCompletion.id)).scalar() or 0
    total_tasks_created = db.query(func.count(Task.id)).scalar() or 0
    open_issues_count = (
        db.query(func.count(ReportedIssue.id))
        .filter(ReportedIssue.status.in_(["open", "in_progress"]))
        .scalar()
        or 0
    )
    active_announcements_count = (
        db.query(func.count(PlatformAnnouncement.id))
        .filter(PlatformAnnouncement.is_active.is_(True))
        .scalar()
        or 0
    )

    usage_rows = db.query(AIUsageLog).all()
    total_calls = len(usage_rows)
    successful_calls = sum(1 for r in usage_rows if r.success)
    total_tokens = sum(r.tokens_used for r in usage_rows)
    avg_latency = (
        round(sum(r.latency_ms for r in usage_rows) / total_calls, 2)
        if total_calls > 0
        else 0.0
    )
    by_feature = dict(Counter(r.feature for r in usage_rows))
    by_provider = dict(Counter(r.provider for r in usage_rows))

    return AdminStatsOut(
        system_health="healthy" if db_status == "ok" else "degraded",
        database_status=db_status,
        total_users=total_users,
        active_users=active_users,
        onboarded_users=onboarded_users,
        total_habits_created=total_habits_created,
        total_habit_completions=total_habit_completions,
        total_tasks_created=total_tasks_created,
        open_issues_count=open_issues_count,
        active_announcements_count=active_announcements_count,
        ai_usage=AdminAIUsageSummary(
            total_calls=total_calls,
            successful_calls=successful_calls,
            total_tokens=total_tokens,
            avg_latency_ms=avg_latency,
            by_feature=by_feature,
            by_provider=by_provider,
        ),
    )


@router.get("/api/admin/categories", response_model=List[CategoryOut])
def admin_list_categories(
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return db.query(HabitCategory).order_by(HabitCategory.name.asc()).all()


@router.post("/api/admin/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def admin_create_category(
    payload: CategoryCreate,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    slug = _slugify(payload.slug or payload.name)
    exists = (
        db.query(HabitCategory)
        .filter((HabitCategory.slug == slug) | (HabitCategory.name == payload.name))
        .first()
    )
    if exists:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A category with this name or slug already exists.",
        )

    cat = HabitCategory(
        name=payload.name.strip(),
        slug=slug,
        icon=payload.icon,
        color=payload.color,
        description=payload.description,
        is_default=False,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


@router.put("/api/admin/categories/{category_id}", response_model=CategoryOut)
def admin_update_category(
    category_id: str,
    payload: CategoryUpdate,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    cat = db.query(HabitCategory).filter(HabitCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(cat, field, value)
    db.commit()
    db.refresh(cat)
    return cat


@router.delete("/api/admin/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_category(
    category_id: str,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    cat = db.query(HabitCategory).filter(HabitCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")
    db.delete(cat)
    db.commit()
    return None


@router.get("/api/admin/issues", response_model=List[IssueOut])
def admin_list_issues(
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return db.query(ReportedIssue).order_by(ReportedIssue.created_at.desc()).all()


@router.post("/api/admin/issues", response_model=IssueOut, status_code=status.HTTP_201_CREATED)
def admin_create_issue(
    payload: IssueCreate,
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    issue = ReportedIssue(
        user_id=admin_user.id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        severity=payload.severity,
        status="open",
    )
    db.add(issue)
    db.commit()
    db.refresh(issue)
    return issue


@router.put("/api/admin/issues/{issue_id}", response_model=IssueOut)
def admin_update_issue(
    issue_id: str,
    payload: IssueUpdate,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    issue = db.query(ReportedIssue).filter(ReportedIssue.id == issue_id).first()
    if not issue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(issue, field, value)
    db.commit()
    db.refresh(issue)
    return issue


@router.get("/api/admin/announcements", response_model=List[AnnouncementOut])
def admin_list_announcements(
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return (
        db.query(PlatformAnnouncement)
        .order_by(PlatformAnnouncement.created_at.desc())
        .all()
    )


@router.post("/api/admin/announcements", response_model=AnnouncementOut, status_code=status.HTTP_201_CREATED)
def admin_create_announcement(
    payload: AnnouncementCreate,
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    announcement = PlatformAnnouncement(
        created_by=admin_user.id,
        title=payload.title,
        message=payload.message,
        level=payload.level,
        is_active=payload.is_active,
        expires_at=payload.expires_at,
    )
    db.add(announcement)
    db.commit()
    db.refresh(announcement)
    return announcement


@router.delete("/api/admin/announcements/{announcement_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_announcement(
    announcement_id: str,
    _: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    announcement = (
        db.query(PlatformAnnouncement)
        .filter(PlatformAnnouncement.id == announcement_id)
        .first()
    )
    if not announcement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Announcement not found.",
        )
    db.delete(announcement)
    db.commit()
    return None
