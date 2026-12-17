from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.habit import HabitCategory, HabitStreak
from app.models.user import User, UserPreference, UserProfile

DEFAULT_CATEGORIES = [
    {
        "name": "Health and Fitness",
        "slug": "health-and-fitness",
        "icon": "heart-pulse",
        "color": "#10b981",
        "description": "Physical exercise, nutrition, sleep, and hydration.",
    },
    {
        "name": "Education and Learning",
        "slug": "education-and-learning",
        "icon": "book-open",
        "color": "#3b82f6",
        "description": "Reading, courses, skill acquisition, and study sessions.",
    },
    {
        "name": "Career Development",
        "slug": "career-development",
        "icon": "briefcase",
        "color": "#6366f1",
        "description": "Networking, portfolio building, and career growth.",
    },
    {
        "name": "Productivity",
        "slug": "productivity",
        "icon": "zap",
        "color": "#f59e0b",
        "description": "Deep work, planning, time blocking, and execution.",
    },
    {
        "name": "Mental Wellness",
        "slug": "mental-wellness",
        "icon": "brain",
        "color": "#8b5cf6",
        "description": "Meditation, journaling, breathwork, and digital detox.",
    },
    {
        "name": "Personal Development",
        "slug": "personal-development",
        "icon": "sparkles",
        "color": "#ec4899",
        "description": "Self-reflection, hobbies, creativity, and growth.",
    },
    {
        "name": "Financial Discipline",
        "slug": "financial-discipline",
        "icon": "wallet",
        "color": "#14b8a6",
        "description": "Budgeting, expense tracking, and savings habits.",
    },
    {
        "name": "Daily Lifestyle",
        "slug": "daily-lifestyle",
        "icon": "sun",
        "color": "#f97316",
        "description": "Morning/evening routines, tidying, and daily chores.",
    },
    {
        "name": "Spiritual Activities",
        "slug": "spiritual-activities",
        "icon": "feather",
        "color": "#a855f7",
        "description": "Prayer, gratitude, mindfulness, and purpose.",
    },
]


def seed_default_categories(db: Session) -> None:
    """Ensure all 9 default habit categories exist."""
    existing_slugs = {
        row[0] for row in db.query(HabitCategory.slug).all()
    }
    added = False
    for cat in DEFAULT_CATEGORIES:
        if cat["slug"] not in existing_slugs:
            db.add(
                HabitCategory(
                    name=cat["name"],
                    slug=cat["slug"],
                    icon=cat["icon"],
                    color=cat["color"],
                    description=cat["description"],
                    is_default=True,
                )
            )
            added = True
    if added:
        db.commit()


def seed_default_admin(db: Session) -> None:
    """Create default admin user if not already present."""
    admin_email = "admin@habitflow.ai"
    existing = db.query(User).filter(User.email == admin_email).first()
    if existing:
        return

    admin = User(
        email=admin_email,
        password_hash=hash_password("Admin123!"),
        role="admin",
        is_active=True,
        is_verified=True,
        onboarding_completed=True,
    )
    db.add(admin)
    db.flush()

    db.add(
        UserProfile(
            user_id=admin.id,
            full_name="HabitFlow Admin",
            occupation="Platform Administrator",
        )
    )
    db.add(
        UserPreference(
            user_id=admin.id,
            theme="dark",
        )
    )
    db.add(
        HabitStreak(
            user_id=admin.id,
            habit_id=None,
            current_streak=0,
            longest_streak=0,
            total_completions=0,
            xp_points=0,
            level=1,
        )
    )
    db.commit()


def run_startup_seed(db: Session) -> None:
    """Run all idempotent startup seeders."""
    seed_default_categories(db)
    seed_default_admin(db)
