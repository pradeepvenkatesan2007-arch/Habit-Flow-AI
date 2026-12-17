import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Point tests at an isolated SQLite DB before importing app modules
TEST_DB_PATH = Path(__file__).resolve().parent / "test_habitflow.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"

from app.core.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    Base.metadata.drop_all(bind=engine)
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()


def test_health_and_startup_seed(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"
    assert data["database"] == "ok"

    # Public announcements works before login
    ann = client.get("/api/announcements")
    assert ann.status_code == 200
    assert isinstance(ann.json(), list)


def test_register_login_me_and_password_reset(client: TestClient):
    # Register
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "alice@example.com",
            "password": "Password123!",
            "full_name": "Alice Tester",
        },
    )
    assert reg.status_code == 201
    reg_data = reg.json()
    assert reg_data["access_token"]
    assert reg_data["user"]["email"] == "alice@example.com"
    assert reg_data["user"]["onboarding_completed"] is False

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={"email": "alice@example.com", "password": "Password123!", "full_name": "Dup"},
    )
    assert dup.status_code == 400

    # Login
    login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "Password123!"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Me
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    me_data = me.json()
    assert me_data["user"]["email"] == "alice@example.com"
    assert me_data["profile"]["full_name"] == "Alice Tester"
    assert me_data["preferences"]["theme"] == "light"

    # Forgot password -> returns dev_reset_token in local mode
    forgot = client.post("/api/auth/forgot-password", json={"email": "alice@example.com"})
    assert forgot.status_code == 200
    dev_token = forgot.json()["dev_reset_token"]
    assert dev_token

    # Reset password
    reset = client.post(
        "/api/auth/reset-password",
        json={"token": dev_token, "new_password": "NewPassword456!"},
    )
    assert reset.status_code == 200

    # Old password fails, new password succeeds
    old_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "Password123!"},
    )
    assert old_login.status_code == 401
    new_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "NewPassword456!"},
    )
    assert new_login.status_code == 200

    # Logout
    logout = client.post("/api/auth/logout", headers=headers)
    assert logout.status_code == 200


def test_google_oauth_local_mode(client: TestClient):
    res = client.post(
        "/api/auth/google",
        json={
            "email": "google.user@example.com",
            "name": "Google Dev User",
            "google_id": "g-dev-12345",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["access_token"]
    assert body["auth_mode"] == "local_dev_google"
    assert body["user"]["email"] == "google.user@example.com"
    assert body["user"]["is_verified"] is True


def test_profile_preferences_and_onboarding(client: TestClient):
    login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "NewPassword456!"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # Onboarding submission
    onb = client.post(
        "/api/onboarding",
        headers=headers,
        json={
            "full_name": "Alice HabitFlow",
            "age": 26,
            "occupation": "Software Engineer",
            "wake_up_time": "06:30",
            "sleep_time": "22:30",
            "work_start_time": "09:00",
            "work_end_time": "17:30",
            "daily_free_time_minutes": 150,
            "interests": ["fitness", "coding", "reading"],
            "fitness_goals": "Run 5k 3x a week",
            "learning_goals": "Master system design",
            "short_term_goals": "Build a 14-day morning routine streak",
            "long_term_goals": "Lead engineering architecture",
            "theme": "dark",
            "morning_summary_time": "07:00",
            "evening_summary_time": "21:15",
            "water_reminder_interval_min": 60,
        },
    )
    assert onb.status_code == 200
    data = onb.json()
    assert data["profile"]["occupation"] == "Software Engineer"
    assert data["preferences"]["theme"] == "dark"
    assert data["schedule"] is not None
    assert len(data["schedule"]["activities"]) >= 3
    assert len(data["habits"]) >= 3

    # Verify onboarding_completed updated
    me = client.get("/api/auth/me", headers=headers)
    assert me.json()["user"]["onboarding_completed"] is True

    # Profile & preferences PUT
    prof_put = client.put(
        "/api/profile",
        headers=headers,
        json={"daily_free_time_minutes": 180},
    )
    assert prof_put.status_code == 200
    assert prof_put.json()["daily_free_time_minutes"] == 180

    pref_put = client.put(
        "/api/preferences",
        headers=headers,
        json={"vacation_mode": True},
    )
    assert pref_put.status_code == 200
    assert pref_put.json()["vacation_mode"] is True


def test_notifications_and_reminders(client: TestClient):
    login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "NewPassword456!"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # Create reminder
    rem_res = client.post(
        "/api/notifications/reminders",
        headers=headers,
        json={
            "title": "Midday Stretch",
            "message": "Stand up and stretch for 3 minutes.",
            "reminder_type": "custom",
            "trigger_time": "13:00",
            "channel": "browser",
        },
    )
    assert rem_res.status_code == 201
    rem_id = rem_res.json()["id"]

    # List reminders
    rems = client.get("/api/notifications/reminders", headers=headers)
    assert rems.status_code == 200
    assert any(r["id"] == rem_id for r in rems.json())

    # Update reminder
    upd = client.put(
        f"/api/notifications/reminders/{rem_id}",
        headers=headers,
        json={"trigger_time": "13:15"},
    )
    assert upd.status_code == 200
    assert upd.json()["trigger_time"] == "13:15"

    # Dispatch due notifications (force=true for deterministic test)
    disp = client.post("/api/notifications/dispatch-due?force=true", headers=headers)
    assert disp.status_code == 200
    assert disp.json()["dispatched_count"] >= 1

    # List notifications & mark read
    notifs = client.get("/api/notifications", headers=headers).json()
    assert len(notifs) >= 1
    first_id = notifs[0]["id"]

    mark_one = client.post(f"/api/notifications/{first_id}/read", headers=headers)
    assert mark_one.status_code == 200
    assert mark_one.json()["is_read"] is True

    mark_all = client.post("/api/notifications/read-all", headers=headers)
    assert mark_all.status_code == 200

    # Delete reminder
    del_res = client.delete(f"/api/notifications/reminders/{rem_id}", headers=headers)
    assert del_res.status_code == 204


def test_admin_rbac_stats_categories_issues_announcements(client: TestClient):
    # Non-admin denied
    user_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "NewPassword456!"},
    )
    user_headers = {"Authorization": f"Bearer {user_login.json()['access_token']}"}
    assert client.get("/api/admin/stats", headers=user_headers).status_code == 403

    # User can report issue
    issue_res = client.post(
        "/api/issues",
        headers=user_headers,
        json={
            "title": "Calendar color tweak",
            "description": "Would love higher contrast on dark mode calendar cards.",
            "category": "feedback",
            "severity": "low",
        },
    )
    assert issue_res.status_code == 201
    issue_id = issue_res.json()["id"]

    # Seeded admin login
    admin_login = client.post(
        "/api/auth/login",
        json={"email": "admin@habitflow.ai", "password": "Admin123!"},
    )
    assert admin_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    # Admin stats (aggregated only)
    stats = client.get("/api/admin/stats", headers=admin_headers)
    assert stats.status_code == 200
    s_data = stats.json()
    assert s_data["total_users"] >= 3
    assert s_data["onboarded_users"] >= 2
    assert "schedules" not in s_data
    assert "journals" not in s_data

    # Admin categories (9 seeded + CRUD)
    cats = client.get("/api/admin/categories", headers=admin_headers).json()
    assert len(cats) == 9

    new_cat = client.post(
        "/api/admin/categories",
        headers=admin_headers,
        json={"name": "Creative Writing", "icon": "pen", "color": "#0ea5e9"},
    )
    assert new_cat.status_code == 201
    cat_id = new_cat.json()["id"]
    assert client.put(
        f"/api/admin/categories/{cat_id}",
        headers=admin_headers,
        json={"color": "#0284c7"},
    ).status_code == 200
    assert client.delete(f"/api/admin/categories/{cat_id}", headers=admin_headers).status_code == 204

    # Admin issues management
    issues = client.get("/api/admin/issues", headers=admin_headers).json()
    assert any(i["id"] == issue_id for i in issues)
    upd_issue = client.put(
        f"/api/admin/issues/{issue_id}",
        headers=admin_headers,
        json={"status": "resolved", "admin_notes": "Scheduled for next UI polish."},
    )
    assert upd_issue.status_code == 200
    assert upd_issue.json()["status"] == "resolved"

    # Admin announcements CRUD & public visibility
    ann_res = client.post(
        "/api/admin/announcements",
        headers=admin_headers,
        json={
            "title": "Welcome to HabitFlow v1.0",
            "message": "AI schedule generator is now live!",
            "level": "success",
            "is_active": True,
        },
    )
    assert ann_res.status_code == 201
    ann_id = ann_res.json()["id"]

    public_anns = client.get("/api/announcements").json()
    assert any(a["id"] == ann_id for a in public_anns)

    assert client.delete(f"/api/admin/announcements/{ann_id}", headers=admin_headers).status_code == 204
