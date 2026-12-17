# HabitFlow AI — PostgreSQL & Supabase Database Schema

This directory contains the production PostgreSQL / Supabase relational schema (`postgres_schema.sql`) and operational guidelines for backup, point-in-time recovery, and Row Level Security (RLS).

## Overview

The schema defines all 22 tables required by HabitFlow AI:

1. **Identity & Auth**: `users`, `password_reset_tokens`
2. **User Configuration**: `user_profiles`, `user_preferences`
3. **Habits & Gamification**: `habit_categories`, `habits`, `habit_completions`, `habit_streaks`, `achievements`
4. **Scheduling & Tasks**: `daily_schedules`, `schedule_activities`, `tasks`
5. **Wellness & Reflection**: `goals`, `daily_journals`, `focus_sessions`
6. **Notifications & Reminders**: `reminders`, `notifications`
7. **AI & Reporting**: `productivity_reports`, `ai_recommendations`, `ai_usage_logs`
8. **Platform Administration**: `reported_issues`, `platform_announcements`

## Applying to PostgreSQL / Supabase

### Local PostgreSQL
```bash
createdb habitflow
psql -d habitflow -f database/postgres_schema.sql
```

### Supabase
1. Open the **SQL Editor** in your Supabase project dashboard.
2. Paste and execute the contents of `database/postgres_schema.sql`.
3. Note: The RLS policies use `auth.uid()` (provided by Supabase Auth) or a session variable `current_setting('app.current_user_id', true)` when running standalone PostgreSQL with a custom backend JWT. If connecting from a trusted backend service role (e.g., FastAPI via `DATABASE_URL` with the `postgres` / `service_role` user), RLS is bypassed unless `SET LOCAL ROLE` / `app.current_user_id` is applied per request.

## Security & Privacy Guarantees

- **Row Level Security (RLS)** is enabled on all user-owned tables (`user_profiles`, `user_preferences`, `habits`, `habit_completions`, `daily_schedules`, `schedule_activities`, `tasks`, `goals`, `reminders`, `notifications`, `habit_streaks`, `achievements`, `daily_journals`, `productivity_reports`, `ai_recommendations`, `focus_sessions`, `reported_issues`).
- **Admin Isolation**: Admin analytics query aggregated counts and `ai_usage_logs` only; private user schedules (`daily_schedules`, `schedule_activities`) and journals (`daily_journals`) are strictly isolated to the owning user.
- **Automatic Timestamps**: `update_updated_at_column()` trigger updates `updated_at` automatically on `UPDATE`.

## Backup & Recovery Strategy

### Automated Logical Backups (`pg_dump`)
Run daily compressed logical backups:
```bash
pg_dump "$DATABASE_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="habitflow_backup_$(date +%Y%m%d_%H%M%S).dump"
```

### Restoring from Backup (`pg_restore`)
```bash
createdb habitflow_restore
pg_restore \
  --dbname=habitflow_restore \
  --no-owner \
  --no-privileges \
  --clean --if-exists \
  habitflow_backup_YYYYMMDD_HHMMSS.dump
```

### Supabase Point-in-Time Recovery (PITR) & Daily Snapshots
- Enable **Daily Backups** (included on Pro plans) or **PITR** for continuous WAL archiving with second-level recovery granularity.
- Verify backups monthly by restoring into a staging database and running schema integrity checks:
  ```sql
  SELECT table_name
  FROM information_schema.tables
  WHERE table_schema = 'public'
  ORDER BY table_name;
  ```

### SQLite Local Development Backup
For local SQLite development (`backend/habitflow.db`), back up safely while the server is running using SQLite's online backup API:
```bash
sqlite3 backend/habitflow.db ".backup 'backend/habitflow_backup.db'"
```
