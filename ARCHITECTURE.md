# HabitFlow AI — Architecture & API Contract

## Tagline
"One Person. One Personalized Schedule. Better Habits. A Better Life."

## Tech Stack
- **Frontend**: React + Vite + Tailwind CSS + Framer Motion + Recharts + Lucide Icons (`frontend/`, dev port `5173`, proxies `/api` to `http://127.0.0.1:8000`)
- **Backend**: Python FastAPI + SQLAlchemy 2.0 + Pydantic v2 + Uvicorn (`backend/`, port `8000`)
- **Database**:
  - Local dev default: SQLite (`backend/habitflow.db`) via `DATABASE_URL`
  - Production PostgreSQL / Supabase: Full relational schema + Row Level Security (RLS) in `database/postgres_schema.sql`

## Database Tables (17 Core Tables)
1. `users` (id, email, password_hash, google_id, role ['user'|'admin'], is_active, is_verified, onboarding_completed, created_at, updated_at)
2. `user_profiles` (id, user_id, full_name, age, occupation, wake_up_time, sleep_time, work_start_time, work_end_time, daily_free_time_minutes, interests_json, fitness_goals, learning_goals, short_term_goals, long_term_goals, preferred_reminder_times_json, avatar_url, updated_at)
3. `user_preferences` (id, user_id, theme ['light'|'dark'], browser_notifications, email_notifications, morning_summary_time, evening_summary_time, water_reminder_interval_min, weekend_wake_time, weekend_sleep_time, vacation_mode, timezone, updated_at)
4. `habit_categories` (id, name, slug, icon, color, description, is_default) — 9 defaults: Health and Fitness, Education and Learning, Career Development, Productivity, Mental Wellness, Personal Development, Financial Discipline, Daily Lifestyle, Spiritual Activities
5. `habits` (id, user_id, category_id, name, description, start_date, target_frequency, frequency_type ['daily'|'weekly'|'custom'], custom_days_json, preferred_time, duration_minutes, reminder_enabled, reminder_time, is_active, created_at, updated_at)
6. `habit_completions` (id, habit_id, user_id, completed_date, status ['completed'|'skipped'|'missed'], duration_actual_minutes, notes, completed_at)
7. `daily_schedules` (id, user_id, schedule_date, mode ['weekday'|'weekend'|'vacation'], generated_by ['ai'|'manual'], summary, total_planned_minutes, created_at, updated_at)
8. `schedule_activities` (id, schedule_id, user_id, title, description, category, start_time, end_time, duration_minutes, is_recurring, recurrence_rule, priority ['high'|'medium'|'low'], status ['pending'|'in_progress'|'completed'|'cancelled'], source ['ai'|'manual'|'task'|'habit'], source_id, color, created_at, updated_at)
9. `tasks` (id, user_id, title, description, category, priority ['high'|'medium'|'low'], deadline, scheduled_date, start_time, end_time, estimated_minutes, status ['pending'|'completed'|'rescheduled'], completed_at, created_at, updated_at)
10. `goals` (id, user_id, title, description, term ['short_term'|'long_term'], category, target_date, progress_percent, status ['active'|'completed'|'paused'], milestones_json, created_at, updated_at)
11. `reminders` (id, user_id, title, message, reminder_type, trigger_time, days_of_week_json, channel ['browser'|'email'|'both'], is_enabled, related_type, related_id, created_at)
12. `notifications` (id, user_id, title, message, notification_type, is_read, action_url, created_at)
13. `habit_streaks` (id, user_id, habit_id [nullable for global streak], current_streak, longest_streak, total_completions, xp_points, level, last_completed_date, updated_at)
14. `achievements` (id, user_id, badge_key, title, description, icon, xp_reward, unlocked_at)
15. `daily_journals` (id, user_id, journal_date, mood_score, energy_score, gratitude, reflection, wins, challenges, created_at, updated_at)
16. `productivity_reports` (id, user_id, report_type ['weekly'|'monthly'], period_start, period_end, metrics_json, ai_summary, created_at)
17. `ai_recommendations` (id, user_id, rec_type ['schedule_adjustment'|'new_habit'|'routine_optimization'|'task_reschedule'|'weekly_plan'], title, content, proposed_changes_json, status ['pending'|'approved'|'rejected'], created_at, resolved_at)
18. `focus_sessions` (id, user_id, title, duration_minutes, session_type ['pomodoro'|'deep_work'|'break'], related_task_id, related_habit_id, status ['completed'|'interrupted'], started_at, ended_at)
19. `reported_issues` & `platform_announcements` & `ai_usage_logs` (for Admin dashboard without exposing private user schedules/journals)
20. `password_reset_tokens` (for forgot/reset password flow)

## API Endpoints (`/api/...`)

### Auth & Profile (`/api/auth`, `/api/profile`, `/api/onboarding`)
- `POST /api/auth/register` -> `{ email, password, full_name }` -> `{ access_token, user }`
- `POST /api/auth/login` -> `{ email, password }` -> `{ access_token, user }`
- `POST /api/auth/google` -> `{ credential, email?, name?, google_id? }` -> verifies Google ID token (or configured dev/demo Google OAuth client flow when `GOOGLE_CLIENT_ID` is unset/mocked cleanly with clear indicator) -> `{ access_token, user }`
- `POST /api/auth/forgot-password` -> `{ email }` -> creates reset token, returns status (and `dev_reset_token` when SMTP is not configured so local testing works)
- `POST /api/auth/reset-password` -> `{ token, new_password }`
- `POST /api/auth/logout`
- `GET /api/auth/me` -> current user + profile + preferences
- `POST /api/onboarding` -> saves full onboarding profile & preferences, generates personalized AI schedule for today, seeds starter personalized habits & reminders, returns `{ profile, preferences, schedule, habits }`
- `GET /api/profile` & `PUT /api/profile`
- `GET /api/preferences` & `PUT /api/preferences`

### Schedules & Calendar (`/api/schedules`)
- `GET /api/schedules/today` -> today's schedule + activities + free slots + conflict flags
- `GET /api/schedules/range?start=YYYY-MM-DD&end=YYYY-MM-DD` -> schedules & activities for daily/weekly/monthly calendar
- `POST /api/schedules/generate` -> `{ date?, mode?, force_regenerate? }` -> generates personalized AI schedule for date
- `POST /api/schedules/activities` -> adds activity; returns `409 Conflict` with conflicting events unless `allow_overlap=true` (never silently overwrites!)
- `PUT /api/schedules/activities/{id}` -> updates/reschedules/resizes activity; returns `409 Conflict` on overlap unless `allow_overlap=true`
- `DELETE /api/schedules/activities/{id}`
- `GET /api/schedules/free-slots?date=YYYY-MM-DD&min_minutes=30`

### Habits & Gamification (`/api/habits`)
- `GET /api/habits/categories`
- `GET /api/habits` -> user's habits + today completion status + streak info
- `POST /api/habits` -> create habit
- `PUT /api/habits/{id}`
- `DELETE /api/habits/{id}`
- `POST /api/habits/{id}/complete` -> `{ date?, status?: 'completed'|'skipped', duration_actual_minutes?, notes? }` -> updates streak, awards XP, checks & unlocks achievements
- `GET /api/habits/gamification` -> global streak, XP, level, achievements, unlocked & locked badges

### Tasks (`/api/tasks`)
- `GET /api/tasks?status=&priority=&date=`
- `POST /api/tasks`
- `PUT /api/tasks/{id}`
- `DELETE /api/tasks/{id}`
- `POST /api/tasks/{id}/complete`
- `GET /api/tasks/reschedule-suggestions` -> unfinished overdue/yesterday tasks paired with open free slots today
- `POST /api/tasks/{id}/apply-reschedule` -> `{ date, start_time, end_time }`

### AI Personal Assistant (`/api/ai`)
- `POST /api/ai/chat` -> `{ message, date? }` -> inspects user's real DB context, returns `{ reply, recommendations, proposed_changes? }` (never modifies schedule without approval!)
- `GET /api/ai/recommendations`
- `POST /api/ai/recommendations/{id}/approve` -> applies proposed schedule/habit changes (checking conflicts)
- `POST /api/ai/recommendations/{id}/reject`
- `POST /api/ai/suggest-habits` -> returns personalized habit recommendations
- `POST /api/ai/weekly-plan` -> generates AI weekly improvement plan

### Analytics & Reports (`/api/analytics`)
- `GET /api/analytics/dashboard` -> dashboard summary (today %, streaks, productivity score, weekly chart data, motivational quote, goal progress, upcoming reminders)
- `GET /api/analytics/detailed?range=7d|30d` -> full analytics charts, category breakdown, most consistent & needs improvement habits, time spent
- `POST /api/analytics/reports/generate?report_type=weekly|monthly` -> generates & stores AI progress summary
- `GET /api/analytics/reports`
- `GET /api/analytics/export-pdf` -> generates downloadable PDF report (`application/pdf`) using ReportLab/FPDF or returns structured PDF bytes!

### Wellness: Goals, Journals, Focus (`/api/wellness`)
- `GET/POST/PUT/DELETE /api/wellness/goals`
- `GET/POST/PUT /api/wellness/journals`
- `GET/POST /api/wellness/focus-sessions`

### Notifications & Reminders (`/api/notifications`)
- `GET /api/notifications`
- `POST /api/notifications/{id}/read`
- `POST /api/notifications/read-all`
- `GET/POST/PUT/DELETE /api/notifications/reminders`
- `POST /api/notifications/dispatch-due` -> checks due reminders/morning/evening summaries and triggers notifications

### Admin (`/api/admin`) — requires `role == 'admin'`
- `GET /api/admin/stats` -> aggregated user stats, health, AI usage (NO private user schedules/journals!)
- `GET/POST/PUT/DELETE /api/admin/categories`
- `GET/POST/PUT /api/admin/issues` (plus `POST /api/issues` for users to report issues)
- `GET/POST/DELETE /api/admin/announcements` (plus `GET /api/announcements` for active announcements)
