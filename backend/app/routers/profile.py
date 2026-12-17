from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User, UserPreference, UserProfile
from app.schemas.profile import (
    OnboardingRequest,
    UserPreferenceOut,
    UserPreferenceUpdate,
    UserProfileOut,
    UserProfileUpdate,
)
from app.services.ai_schedule_hook import run_onboarding_ai_setup

router = APIRouter(prefix="/api", tags=["Profile & Onboarding"])


def _get_or_create_profile(db: Session, user: User) -> UserProfile:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def _get_or_create_preferences(db: Session, user: User) -> UserPreference:
    prefs = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not prefs:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    return prefs


@router.get("/profile", response_model=UserProfileOut)
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_or_create_profile(db, current_user)


@router.put("/profile", response_model=UserProfileOut)
def update_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/preferences", response_model=UserPreferenceOut)
def get_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_or_create_preferences(db, current_user)


@router.put("/preferences", response_model=UserPreferenceOut)
def update_preferences(
    payload: UserPreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prefs = _get_or_create_preferences(db, current_user)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(prefs, field, value)
    db.commit()
    db.refresh(prefs)
    return prefs


@router.post("/onboarding")
def complete_onboarding(
    payload: OnboardingRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    prefs = _get_or_create_preferences(db, current_user)

    profile.full_name = payload.full_name.strip()
    profile.age = payload.age
    profile.occupation = payload.occupation
    profile.wake_up_time = payload.wake_up_time
    profile.sleep_time = payload.sleep_time
    profile.work_start_time = payload.work_start_time
    profile.work_end_time = payload.work_end_time
    profile.daily_free_time_minutes = payload.daily_free_time_minutes
    profile.interests_json = payload.interests_json
    profile.fitness_goals = payload.fitness_goals
    profile.learning_goals = payload.learning_goals
    profile.short_term_goals = payload.short_term_goals
    profile.long_term_goals = payload.long_term_goals
    profile.preferred_reminder_times_json = payload.preferred_reminder_times_json or {
        "morning_summary": payload.morning_summary_time,
        "evening_summary": payload.evening_summary_time,
        "water_interval_min": payload.water_reminder_interval_min,
    }

    prefs.theme = payload.theme
    prefs.browser_notifications = payload.browser_notifications
    prefs.email_notifications = payload.email_notifications
    prefs.morning_summary_time = payload.morning_summary_time
    prefs.evening_summary_time = payload.evening_summary_time
    prefs.water_reminder_interval_min = payload.water_reminder_interval_min
    prefs.weekend_wake_time = payload.weekend_wake_time
    prefs.weekend_sleep_time = payload.weekend_sleep_time
    prefs.timezone = payload.timezone

    current_user.onboarding_completed = True
    db.commit()
    db.refresh(profile)
    db.refresh(prefs)

    ai_bundle = run_onboarding_ai_setup(db, current_user, profile, prefs)

    return {
        "profile": UserProfileOut.model_validate(profile),
        "preferences": UserPreferenceOut.model_validate(prefs),
        "schedule": ai_bundle.get("schedule"),
        "habits": ai_bundle.get("habits", []),
    }
