import os
from datetime import date, timedelta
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


def _register_and_login(client: TestClient, email: str, full_name: str) -> dict:
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "password": "Password123!", "full_name": full_name},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_personalized_schedule_differentiation_and_modes(client: TestClient):
    headers_a = _register_and_login(client, "eng.user@example.com", "Alex Engineer")
    headers_b = _register_and_login(client, "med.user@example.com", "Maya MedStudent")

    onb_a = client.post(
        "/api/onboarding",
        headers=headers_a,
        json={
            "full_name": "Alex Engineer",
            "age": 28,
            "occupation": "Software Engineer",
            "wake_up_time": "06:00",
            "sleep_time": "22:00",
            "work_start_time": "09:00",
            "work_end_time": "17:00",
            "daily_free_time_minutes": 150,
            "interests": ["coding", "running"],
            "fitness_goals": "Run 10k marathon prep",
            "learning_goals": "Distributed systems design",
            "short_term_goals": "Ship backend microservice",
            "long_term_goals": "Staff Architect",
        },
    )
    assert onb_a.status_code == 200

    onb_b = client.post(
        "/api/onboarding",
        headers=headers_b,
        json={
            "full_name": "Maya MedStudent",
            "age": 23,
            "occupation": "Medical Student",
            "wake_up_time": "08:00",
            "sleep_time": "23:30",
            "work_start_time": "10:30",
            "work_end_time": "18:30",
            "daily_free_time_minutes": 120,
            "interests": ["painting", "meditation"],
            "fitness_goals": "Morning yoga mobility",
            "learning_goals": "Cardiology clinical rotations",
            "short_term_goals": "Ace cardiology exam",
            "long_term_goals": "Become resident physician",
        },
    )
    assert onb_b.status_code == 200

    sched_a = client.get("/api/schedules/today", headers=headers_a).json()
    sched_b = client.get("/api/schedules/today", headers=headers_b).json()

    assert sched_a["has_conflicts"] is False
    assert sched_b["has_conflicts"] is False

    # Two different users MUST get genuinely different schedules
    titles_a = [act["title"] for act in sched_a["activities"]]
    titles_b = [act["title"] for act in sched_b["activities"]]
    assert titles_a != titles_b
    assert sched_a["activities"][0]["start_time"] != sched_b["activities"][0]["start_time"]
    assert any("Software Engineer" in t or "Distributed" in t or "10k" in t for t in titles_a)
    assert any("Medical Student" in t or "Cardiology" in t or "yoga" in t.lower() for t in titles_b)

    # Generate weekend & vacation mode schedules for a future date
    future = (date.today() + timedelta(days=3)).isoformat()
    gen_vac = client.post(
        "/api/schedules/generate",
        headers=headers_a,
        json={"date": future, "mode": "vacation", "force_regenerate": True},
    )
    assert gen_vac.status_code == 200
    assert gen_vac.json()["mode"] == "vacation"
    assert gen_vac.json()["has_conflicts"] is False

    # Range query returns schedules
    rng = client.get(
        f"/api/schedules/range?start={date.today().isoformat()}&end={future}",
        headers=headers_a,
    )
    assert rng.status_code == 200
    assert len(rng.json()["schedules"]) >= 2

    # Free slots endpoint
    slots = client.get(f"/api/schedules/free-slots?date={future}&min_minutes=20", headers=headers_a)
    assert slots.status_code == 200
    assert isinstance(slots.json()["free_slots"], list)


def test_schedule_activity_409_conflict_and_crud(client: TestClient):
    headers = _register_and_login(client, "sched.conflict@example.com", "Sam Scheduler")
    target_d = (date.today() + timedelta(days=5)).isoformat()

    # Add first block 10:00 - 11:00
    a1 = client.post(
        "/api/schedules/activities",
        headers=headers,
        json={
            "schedule_date": target_d,
            "title": "Architecture Review",
            "start_time": "10:00",
            "end_time": "11:00",
            "priority": "high",
        },
    )
    assert a1.status_code == 201
    act1_id = a1.json()["id"]

    # Overlapping block 10:30 - 11:30 must return 409 Conflict with detail & conflicts
    conflict_res = client.post(
        "/api/schedules/activities",
        headers=headers,
        json={
            "schedule_date": target_d,
            "title": "Overlapping Call",
            "start_time": "10:30",
            "end_time": "11:30",
        },
    )
    assert conflict_res.status_code == 409
    c_body = conflict_res.json()
    assert "detail" in c_body
    assert len(c_body["conflicts"]) == 1
    assert c_body["conflicts"][0]["id"] == act1_id

    # allow_overlap=True succeeds
    allowed = client.post(
        "/api/schedules/activities",
        headers=headers,
        json={
            "schedule_date": target_d,
            "title": "Optional Overlap",
            "start_time": "10:30",
            "end_time": "11:15",
            "allow_overlap": True,
        },
    )
    assert allowed.status_code == 201
    act2_id = allowed.json()["id"]

    # Reschedule act2 to free slot 14:00 - 15:00
    upd_ok = client.put(
        f"/api/schedules/activities/{act2_id}",
        headers=headers,
        json={"start_time": "14:00", "duration_minutes": 60},
    )
    assert upd_ok.status_code == 200
    assert upd_ok.json()["end_time"] == "15:00"

    # Attempt to move act2 back onto act1 without allow_overlap -> 409
    upd_conflict = client.put(
        f"/api/schedules/activities/{act2_id}",
        headers=headers,
        json={"start_time": "10:15", "end_time": "10:45"},
    )
    assert upd_conflict.status_code == 409

    # Delete act2 -> 204
    del_res = client.delete(f"/api/schedules/activities/{act2_id}", headers=headers)
    assert del_res.status_code == 204


def test_habits_streaks_xp_badges_and_compassionate_restart(client: TestClient):
    headers = _register_and_login(client, "habit.hero@example.com", "Hannah Habits")

    cats = client.get("/api/habits/categories", headers=headers)
    assert cats.status_code == 200
    assert len(cats.json()) == 9
    fitness_cat_id = cats.json()[0]["id"]

    # Create habit
    h_res = client.post(
        "/api/habits",
        headers=headers,
        json={
            "category_id": fitness_cat_id,
            "name": "Daily Kettlebell Swing",
            "description": "15 mins strength training",
            "preferred_time": "07:30",
            "duration_minutes": 15,
        },
    )
    assert h_res.status_code == 201
    habit_id = h_res.json()["id"]

    # Update habit
    h_upd = client.put(
        f"/api/habits/{habit_id}",
        headers=headers,
        json={"duration_minutes": 20},
    )
    assert h_upd.status_code == 200
    assert h_upd.json()["duration_minutes"] == 20

    # Complete for 3 consecutive days: today-2, today-1, today
    today = date.today()
    d_minus_2 = (today - timedelta(days=2)).isoformat()
    d_minus_1 = (today - timedelta(days=1)).isoformat()
    d_today = today.isoformat()

    r1 = client.post(f"/api/habits/{habit_id}/complete", headers=headers, json={"date": d_minus_2, "status": "completed"})
    assert r1.status_code == 200
    assert r1.json()["xp_earned"] > 0
    xp_after_r1 = r1.json()["gamification"]["xp_points"]

    # Idempotency check on same date: repeating completion does NOT award duplicate XP
    r1_dup = client.post(f"/api/habits/{habit_id}/complete", headers=headers, json={"date": d_minus_2, "status": "completed"})
    assert r1_dup.status_code == 200
    assert r1_dup.json()["xp_earned"] == 0
    assert r1_dup.json()["gamification"]["xp_points"] == xp_after_r1

    r2 = client.post(f"/api/habits/{habit_id}/complete", headers=headers, json={"date": d_minus_1, "status": "completed"})
    assert r2.status_code == 200

    r3 = client.post(f"/api/habits/{habit_id}/complete", headers=headers, json={"date": d_today, "status": "completed"})
    assert r3.status_code == 200
    g_data = r3.json()["gamification"]
    assert g_data["current_streak"] == 3
    assert g_data["longest_streak"] >= 3

    unlocked_keys = {b["badge_key"] for b in g_data["unlocked_badges"]}
    assert "first_step" in unlocked_keys
    assert "streak_3" in unlocked_keys

    # Notification inserted for badge unlock
    notifs = client.get("/api/notifications", headers=headers).json()
    assert any(n["notification_type"] == "achievement" for n in notifs)

    # Compassionate restart: skipping/missing on a date never reduces XP below 0 or penalizes XP
    xp_before_skip = g_data["xp_points"]
    skip_res = client.post(
        f"/api/habits/{habit_id}/complete",
        headers=headers,
        json={"date": (today - timedelta(days=5)).isoformat(), "status": "skipped"},
    )
    assert skip_res.status_code == 200
    assert skip_res.json()["xp_earned"] == 0
    assert skip_res.json()["gamification"]["xp_points"] >= xp_before_skip

    # GET /api/habits shows today's completion & streak
    habits_list = client.get("/api/habits", headers=headers).json()
    assert len(habits_list) == 1
    assert habits_list[0]["completed_today"] is True
    assert habits_list[0]["today_status"] == "completed"
    assert habits_list[0]["current_streak"] == 3

    # GET /api/habits/gamification
    gam = client.get("/api/habits/gamification", headers=headers).json()
    assert gam["level"] >= 1
    assert "weekly_streak" in gam
    assert "monthly_streak" in gam
    assert len(gam["locked_badges"]) >= 1


def test_tasks_rescheduler_and_completion_xp(client: TestClient):
    headers = _register_and_login(client, "task.master@example.com", "Tom Tasks")

    yesterday = (date.today() - timedelta(days=1)).isoformat()
    today_str = date.today().isoformat()

    # Overdue task
    t_over = client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Submit Quarterly Report",
            "priority": "high",
            "scheduled_date": yesterday,
            "estimated_minutes": 45,
        },
    )
    assert t_over.status_code == 201
    over_id = t_over.json()["id"]

    # Unscheduled task
    t_unsched = client.post(
        "/api/tasks",
        headers=headers,
        json={"title": "Clean Inbox", "priority": "low", "estimated_minutes": 20},
    )
    assert t_unsched.status_code == 201
    unsched_id = t_unsched.json()["id"]

    # Suggestions pair both tasks with real free slots
    sugg = client.get(f"/api/tasks/reschedule-suggestions?date={today_str}", headers=headers)
    assert sugg.status_code == 200
    s_list = sugg.json()["suggestions"]
    s_task_ids = {item["task"]["id"] for item in s_list}
    assert over_id in s_task_ids
    assert unsched_id in s_task_ids

    # Apply reschedule on first suggestion
    chosen = next(item for item in s_list if item["task"]["id"] == over_id)
    apply_res = client.post(
        f"/api/tasks/{over_id}/apply-reschedule",
        headers=headers,
        json={
            "date": chosen["suggested_date"],
            "start_time": chosen["start_time"],
            "end_time": chosen["end_time"],
            "add_to_schedule": True,
        },
    )
    assert apply_res.status_code == 200
    assert apply_res.json()["task"]["status"] == "rescheduled"
    assert apply_res.json()["activity"] is not None

    # Applying another task to the exact same slot conflicts (409)
    conflict_apply = client.post(
        f"/api/tasks/{unsched_id}/apply-reschedule",
        headers=headers,
        json={
            "date": chosen["suggested_date"],
            "start_time": chosen["start_time"],
            "end_time": chosen["end_time"],
            "add_to_schedule": True,
        },
    )
    assert conflict_apply.status_code == 409

    # Complete task awards +15 XP (idempotent on repeat)
    comp1 = client.post(f"/api/tasks/{over_id}/complete", headers=headers)
    assert comp1.status_code == 200
    assert comp1.json()["xp_earned"] == 15
    assert comp1.json()["task"]["status"] == "completed"

    comp2 = client.post(f"/api/tasks/{over_id}/complete", headers=headers)
    assert comp2.status_code == 200
    assert comp2.json()["xp_earned"] == 0


def test_ai_assistant_approval_only_mutations(client: TestClient):
    headers = _register_and_login(client, "ai.coach@example.com", "Eva Coach")
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    # Generate tomorrow's schedule beforehand so we can verify chat does NOT mutate it
    sched_before = client.post(
        "/api/schedules/generate",
        headers=headers,
        json={"date": tomorrow},
    ).json()
    before_count = len(sched_before["activities"])

    # Ask AI to add study time for an exam tomorrow
    chat_res = client.post(
        "/api/ai/chat",
        headers=headers,
        json={"message": "I have an exam tomorrow and need 60 minutes of study time."},
    )
    assert chat_res.status_code == 200
    chat_data = chat_res.json()
    assert chat_data["reply"]
    assert chat_data["recommendation"] is not None
    rec_id = chat_data["recommendation"]["id"]
    assert chat_data["recommendation"]["status"] == "pending"

    # Schedule MUST NOT have been modified yet!
    rng_before = client.get(
        f"/api/schedules/range?start={tomorrow}&end={tomorrow}",
        headers=headers,
    ).json()
    assert len(rng_before["schedules"][0]["activities"]) == before_count

    # Approve recommendation -> mutates schedule cleanly
    approve_res = client.post(f"/api/ai/recommendations/{rec_id}/approve", headers=headers)
    assert approve_res.status_code == 200
    assert approve_res.json()["recommendation"]["status"] == "approved"
    assert len(approve_res.json()["applied_changes"]) >= 1

    rng_after = client.get(
        f"/api/schedules/range?start={tomorrow}&end={tomorrow}",
        headers=headers,
    ).json()
    assert len(rng_after["schedules"][0]["activities"]) == before_count + 1

    # Reject flow
    chat2 = client.post(
        "/api/ai/chat",
        headers=headers,
        json={"message": "Add a workout block tomorrow."},
    )
    assert chat2.status_code == 200
    rec2_id = chat2.json()["recommendation"]["id"]
    rej_res = client.post(f"/api/ai/recommendations/{rec2_id}/reject", headers=headers)
    assert rej_res.status_code == 200
    assert rej_res.json()["status"] == "rejected"

    # Suggest habits & weekly plan
    sugg_h = client.post("/api/ai/suggest-habits", headers=headers)
    assert sugg_h.status_code == 200
    assert len(sugg_h.json()["suggestions"]) >= 1

    w_plan = client.post("/api/ai/weekly-plan", headers=headers)
    assert w_plan.status_code == 200
    assert len(w_plan.json()["plan"]["daily_themes"]) == 7


def test_analytics_pdf_and_wellness_plus_isolation(client: TestClient):
    headers_a = _register_and_login(client, "well.a@example.com", "Wendy Wellness")
    headers_b = _register_and_login(client, "well.b@example.com", "Bob Intruder")

    # Wellness: Goals CRUD
    g_res = client.post(
        "/api/wellness/goals",
        headers=headers_a,
        json={
            "title": "Read 12 Non-Fiction Books",
            "term": "long_term",
            "progress_percent": 25,
        },
    )
    assert g_res.status_code == 201
    goal_id = g_res.json()["id"]

    g_upd = client.put(
        f"/api/wellness/goals/{goal_id}",
        headers=headers_a,
        json={"progress_percent": 100},
    )
    assert g_upd.status_code == 200
    assert g_upd.json()["status"] == "completed"

    # Wellness: Journals upsert twice on same date
    today_str = date.today().isoformat()
    j1 = client.post(
        "/api/wellness/journals",
        headers=headers_a,
        json={
            "journal_date": today_str,
            "mood_score": 8,
            "energy_score": 7,
            "gratitude": "Supportive team",
            "reflection": "Steady progress",
        },
    )
    assert j1.status_code == 201

    j2 = client.post(
        "/api/wellness/journals",
        headers=headers_a,
        json={
            "journal_date": today_str,
            "mood_score": 9,
            "energy_score": 8,
            "wins": "Finished deep work early",
        },
    )
    assert j2.status_code == 200
    assert j2.json()["mood_score"] == 9
    assert len(client.get("/api/wellness/journals", headers=headers_a).json()) == 1

    # Wellness: Focus sessions
    fs = client.post(
        "/api/wellness/focus-sessions",
        headers=headers_a,
        json={
            "title": "Pomodoro Coding Sprint",
            "duration_minutes": 25,
            "session_type": "pomodoro",
            "status": "completed",
        },
    )
    assert fs.status_code == 201
    assert len(client.get("/api/wellness/focus-sessions", headers=headers_a).json()) == 1

    # Analytics: dashboard, detailed (7d & 30d), reports, PDF export
    dash = client.get("/api/analytics/dashboard", headers=headers_a)
    assert dash.status_code == 200
    assert len(dash.json()["weekly_chart"]) == 7

    det7 = client.get("/api/analytics/detailed?range=7d", headers=headers_a)
    assert det7.status_code == 200
    assert len(det7.json()["daily_series"]) == 7

    det30 = client.get("/api/analytics/detailed?range=30d", headers=headers_a)
    assert det30.status_code == 200
    assert len(det30.json()["daily_series"]) == 30

    rep = client.post("/api/analytics/reports/generate?report_type=weekly", headers=headers_a)
    assert rep.status_code == 201
    assert rep.json()["ai_summary"]

    rep_list = client.get("/api/analytics/reports", headers=headers_a)
    assert rep_list.status_code == 200
    assert len(rep_list.json()) == 1

    pdf_res = client.get("/api/analytics/export-pdf", headers=headers_a)
    assert pdf_res.status_code == 200
    assert "application/pdf" in pdf_res.headers["content-type"]
    assert pdf_res.content.startswith(b"%PDF-")
    assert len(pdf_res.content) > 500

    # Strict cross-user isolation: Bob cannot see or mutate Wendy's data
    assert client.get("/api/wellness/goals", headers=headers_b).json() == []
    assert client.get("/api/wellness/journals", headers=headers_b).json() == []
    assert client.get("/api/wellness/focus-sessions", headers=headers_b).json() == []
    assert client.get("/api/analytics/reports", headers=headers_b).json() == []
    assert client.put(f"/api/wellness/goals/{goal_id}", headers=headers_b, json={"title": "Hacked"}).status_code == 404
    assert client.delete(f"/api/wellness/goals/{goal_id}", headers=headers_b).status_code == 404

    # Create habit & task as Wendy, verify Bob gets 404 on mutate
    w_habit = client.post("/api/habits", headers=headers_a, json={"name": "Private Habit"}).json()
    w_task = client.post("/api/tasks", headers=headers_a, json={"title": "Private Task"}).json()
    assert client.post(f"/api/habits/{w_habit['id']}/complete", headers=headers_b).status_code == 404
    assert client.delete(f"/api/habits/{w_habit['id']}", headers=headers_b).status_code == 404
    assert client.put(f"/api/tasks/{w_task['id']}", headers=headers_b, json={"title": "Stolen"}).status_code == 404
    assert client.delete(f"/api/tasks/{w_task['id']}", headers=headers_b).status_code == 404
