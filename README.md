# HabitFlow AI

**"One Person. One Personalized Schedule. Better Habits. A Better Life."**

An intelligent, AI-powered habit tracking and personalized daily schedule management platform built with **React + Vite + Tailwind CSS + Framer Motion + Recharts** and **Python FastAPI + SQLAlchemy 2.0 + PostgreSQL/Supabase RLS (SQLite zero-config default)**.

## Features Implemented
- **Authentication & Onboarding**: Email/password registration & login, Google OAuth flow, forgot/reset password, 4-step personalized onboarding wizard (occupation, wake/sleep/work hours, free time, interests, goals, reminder preferences).
- **AI Daily Schedule Generator & Interactive Calendar**: Personalized routine generation (distinct per user), Daily/Weekly/Monthly views, HTML5 drag-and-drop rescheduling, duration & recurrence editing, 409 conflict detection (never silently overwrites), free-slot discovery, Weekday/Weekend/Vacation modes.
- **Personal Habit Management & Gamification**: Unlimited habits across 9 categories (plus custom admin categories), daily/weekly/custom frequency, compassionate streaks, XP & levels, and achievement badges.
- **Smart Tasks & Rescheduler**: Priority levels, deadlines, time slots, and automated rescheduling suggestions pairing unfinished tasks with open calendar slots.
- **AI Personal Coach**: Context-aware assistant grounded in real user schedules, habits, tasks, and goals, with approval-gated schedule modifications, habit suggestions, and weekly improvement plans.
- **Analytics & PDF Export**: Interactive Recharts dashboards (7d/30d), category/time breakdowns, consistency rankings, AI weekly/monthly summaries, and downloadable ReportLab PDF reports.
- **Wellness & Notifications**: Short/long-term goals with milestones, daily reflection journal (mood & energy), Pomodoro/Deep Work focus timer, browser push & custom reminder scheduler.
- **Privacy-Preserving Admin Console**: Aggregated user & AI usage telemetry, platform health, category CRUD, issue triage, and announcements (strictly excluding private user schedules & journals).

## Quick Start (Local Development)

### 1. Backend (FastAPI on port 8000)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- API Docs: http://127.0.0.1:8000/docs
- Health Check: http://127.0.0.1:8000/api/health
- Default Admin Account (seeded on startup): `admin@habitflow.ai` / `Admin123!`

### 2. Frontend (Vite on port 5173)
```powershell
cd frontend
npm run dev
```
- App URL: http://localhost:5173

## Running Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

## Production PostgreSQL / Supabase Setup
Apply `database/postgres_schema.sql` (22 tables + Row Level Security policies + triggers + default categories) and set `DATABASE_URL` in `backend/.env` (see `backend/.env.example` and `database/README.md`).
