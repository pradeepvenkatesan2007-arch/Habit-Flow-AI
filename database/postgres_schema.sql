-- ============================================================================
-- HabitFlow AI — Production PostgreSQL / Supabase Relational Schema
-- ============================================================================
-- Covers all 22 tables specified in ARCHITECTURE.md with:
--   * UUID primary keys (gen_random_uuid())
--   * Strict foreign keys & cascades
--   * Performance indexes
--   * Automatic updated_at triggers
--   * Row Level Security (RLS) policies enforcing user-level isolation
--   * Seed data for the 9 default habit categories
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper: Automatic updated_at trigger function
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Helper for RLS: resolves current authenticated user UUID from Supabase auth.uid()
-- or custom PostgreSQL session variable app.current_user_id.
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID AS $$
BEGIN
    BEGIN
        RETURN auth.uid();
    EXCEPTION WHEN OTHERS THEN
        RETURN NULLIF(current_setting('app.current_user_id', true), '')::UUID;
    END;
END;
$$ LANGUAGE plpgsql STABLE;

-- ============================================================================
-- 1. users
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255),
    google_id VARCHAR(255) UNIQUE,
    role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS idx_users_google_id ON public.users (google_id);

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 2. user_profiles
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
    full_name VARCHAR(150) NOT NULL DEFAULT '',
    age INTEGER CHECK (age IS NULL OR (age >= 5 AND age <= 120)),
    occupation VARCHAR(100),
    wake_up_time VARCHAR(10) NOT NULL DEFAULT '07:00',
    sleep_time VARCHAR(10) NOT NULL DEFAULT '23:00',
    work_start_time VARCHAR(10) NOT NULL DEFAULT '09:00',
    work_end_time VARCHAR(10) NOT NULL DEFAULT '17:00',
    daily_free_time_minutes INTEGER NOT NULL DEFAULT 120 CHECK (daily_free_time_minutes >= 0),
    interests_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    fitness_goals TEXT,
    learning_goals TEXT,
    short_term_goals TEXT,
    long_term_goals TEXT,
    preferred_reminder_times_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    avatar_url TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_user_id ON public.user_profiles (user_id);

CREATE TRIGGER trg_user_profiles_updated_at
    BEFORE UPDATE ON public.user_profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 3. user_preferences
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
    theme VARCHAR(10) NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
    browser_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    email_notifications BOOLEAN NOT NULL DEFAULT FALSE,
    morning_summary_time VARCHAR(10) NOT NULL DEFAULT '07:30',
    evening_summary_time VARCHAR(10) NOT NULL DEFAULT '21:00',
    water_reminder_interval_min INTEGER NOT NULL DEFAULT 90 CHECK (water_reminder_interval_min >= 0),
    weekend_wake_time VARCHAR(10) NOT NULL DEFAULT '08:30',
    weekend_sleep_time VARCHAR(10) NOT NULL DEFAULT '23:30',
    vacation_mode BOOLEAN NOT NULL DEFAULT FALSE,
    timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON public.user_preferences (user_id);

CREATE TRIGGER trg_user_preferences_updated_at
    BEFORE UPDATE ON public.user_preferences
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 4. habit_categories
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.habit_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    slug VARCHAR(100) NOT NULL UNIQUE,
    icon VARCHAR(50) NOT NULL DEFAULT 'sparkles',
    color VARCHAR(30) NOT NULL DEFAULT '#6366f1',
    description TEXT,
    is_default BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_habit_categories_slug ON public.habit_categories (slug);

-- ============================================================================
-- 5. habits
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.habits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    category_id UUID REFERENCES public.habit_categories(id) ON DELETE SET NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    start_date DATE NOT NULL DEFAULT CURRENT_DATE,
    target_frequency INTEGER NOT NULL DEFAULT 1 CHECK (target_frequency >= 1),
    frequency_type VARCHAR(20) NOT NULL DEFAULT 'daily' CHECK (frequency_type IN ('daily', 'weekly', 'custom')),
    custom_days_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    preferred_time VARCHAR(10),
    duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes >= 1),
    reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    reminder_time VARCHAR(10),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_habits_user_id ON public.habits (user_id);
CREATE INDEX IF NOT EXISTS idx_habits_category_id ON public.habits (category_id);

CREATE TRIGGER trg_habits_updated_at
    BEFORE UPDATE ON public.habits
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 6. habit_completions
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.habit_completions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    habit_id UUID NOT NULL REFERENCES public.habits(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    completed_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'skipped', 'missed')),
    duration_actual_minutes INTEGER,
    notes TEXT,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_habit_completion_day UNIQUE (habit_id, completed_date)
);

CREATE INDEX IF NOT EXISTS idx_habit_completions_user_date ON public.habit_completions (user_id, completed_date);
CREATE INDEX IF NOT EXISTS idx_habit_completions_habit_id ON public.habit_completions (habit_id);

-- ============================================================================
-- 7. daily_schedules
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.daily_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    schedule_date DATE NOT NULL,
    mode VARCHAR(20) NOT NULL DEFAULT 'weekday' CHECK (mode IN ('weekday', 'weekend', 'vacation')),
    generated_by VARCHAR(20) NOT NULL DEFAULT 'ai' CHECK (generated_by IN ('ai', 'manual')),
    summary TEXT,
    total_planned_minutes INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_daily_schedule_user_date UNIQUE (user_id, schedule_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_schedules_user_date ON public.daily_schedules (user_id, schedule_date);

CREATE TRIGGER trg_daily_schedules_updated_at
    BEFORE UPDATE ON public.daily_schedules
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 8. schedule_activities
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.schedule_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    schedule_id UUID NOT NULL REFERENCES public.daily_schedules(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    category VARCHAR(80) DEFAULT 'General',
    start_time VARCHAR(10) NOT NULL,
    end_time VARCHAR(10) NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes >= 1),
    is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
    recurrence_rule VARCHAR(100),
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
    source VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (source IN ('ai', 'manual', 'task', 'habit')),
    source_id UUID,
    color VARCHAR(30) DEFAULT '#6366f1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_schedule_activities_schedule_id ON public.schedule_activities (schedule_id);
CREATE INDEX IF NOT EXISTS idx_schedule_activities_user_id ON public.schedule_activities (user_id);

CREATE TRIGGER trg_schedule_activities_updated_at
    BEFORE UPDATE ON public.schedule_activities
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 9. tasks
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    category VARCHAR(80) DEFAULT 'General',
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
    deadline TIMESTAMPTZ,
    scheduled_date DATE,
    start_time VARCHAR(10),
    end_time VARCHAR(10),
    estimated_minutes INTEGER NOT NULL DEFAULT 30 CHECK (estimated_minutes >= 1),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rescheduled')),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON public.tasks (user_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_user_scheduled_date ON public.tasks (user_id, scheduled_date);

CREATE TRIGGER trg_tasks_updated_at
    BEFORE UPDATE ON public.tasks
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 10. goals
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    term VARCHAR(20) NOT NULL DEFAULT 'short_term' CHECK (term IN ('short_term', 'long_term')),
    category VARCHAR(80) DEFAULT 'Personal Development',
    target_date DATE,
    progress_percent INTEGER NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
    milestones_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_goals_user_id ON public.goals (user_id);

CREATE TRIGGER trg_goals_updated_at
    BEFORE UPDATE ON public.goals
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 11. reminders
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    message TEXT,
    reminder_type VARCHAR(50) NOT NULL DEFAULT 'custom',
    trigger_time VARCHAR(10) NOT NULL,
    days_of_week_json JSONB NOT NULL DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
    channel VARCHAR(20) NOT NULL DEFAULT 'browser' CHECK (channel IN ('browser', 'email', 'both')),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    related_type VARCHAR(50),
    related_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reminders_user_enabled ON public.reminders (user_id, is_enabled);

-- ============================================================================
-- 12. notifications
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(50) NOT NULL DEFAULT 'info',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    action_url VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications (user_id, is_read, created_at DESC);

-- ============================================================================
-- 13. habit_streaks
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.habit_streaks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    habit_id UUID REFERENCES public.habits(id) ON DELETE CASCADE,
    current_streak INTEGER NOT NULL DEFAULT 0,
    longest_streak INTEGER NOT NULL DEFAULT 0,
    total_completions INTEGER NOT NULL DEFAULT 0,
    xp_points INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    last_completed_date DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_habit_streak_user_habit UNIQUE (user_id, habit_id)
);

CREATE INDEX IF NOT EXISTS idx_habit_streaks_user_id ON public.habit_streaks (user_id);

CREATE TRIGGER trg_habit_streaks_updated_at
    BEFORE UPDATE ON public.habit_streaks
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 14. achievements
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.achievements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    badge_key VARCHAR(100) NOT NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    icon VARCHAR(50) NOT NULL DEFAULT 'award',
    xp_reward INTEGER NOT NULL DEFAULT 50,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_achievement_user_badge UNIQUE (user_id, badge_key)
);

CREATE INDEX IF NOT EXISTS idx_achievements_user_id ON public.achievements (user_id);

-- ============================================================================
-- 15. daily_journals
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.daily_journals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    journal_date DATE NOT NULL,
    mood_score INTEGER CHECK (mood_score IS NULL OR (mood_score >= 1 AND mood_score <= 10)),
    energy_score INTEGER CHECK (energy_score IS NULL OR (energy_score >= 1 AND energy_score <= 10)),
    gratitude TEXT,
    reflection TEXT,
    wins TEXT,
    challenges TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_daily_journal_user_date UNIQUE (user_id, journal_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_journals_user_date ON public.daily_journals (user_id, journal_date);

CREATE TRIGGER trg_daily_journals_updated_at
    BEFORE UPDATE ON public.daily_journals
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 16. productivity_reports
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.productivity_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    report_type VARCHAR(20) NOT NULL DEFAULT 'weekly' CHECK (report_type IN ('weekly', 'monthly')),
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    ai_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_productivity_reports_user_id ON public.productivity_reports (user_id, created_at DESC);

-- ============================================================================
-- 17. ai_recommendations
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ai_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    rec_type VARCHAR(40) NOT NULL CHECK (rec_type IN ('schedule_adjustment', 'new_habit', 'routine_optimization', 'task_reschedule', 'weekly_plan')),
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    proposed_changes_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_ai_recommendations_user_status ON public.ai_recommendations (user_id, status);

-- ============================================================================
-- 18. focus_sessions
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.focus_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL DEFAULT 'Focus Session',
    duration_minutes INTEGER NOT NULL DEFAULT 25 CHECK (duration_minutes >= 1),
    session_type VARCHAR(20) NOT NULL DEFAULT 'pomodoro' CHECK (session_type IN ('pomodoro', 'deep_work', 'break')),
    related_task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
    related_habit_id UUID REFERENCES public.habits(id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'interrupted')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_id ON public.focus_sessions (user_id, started_at DESC);

-- ============================================================================
-- 19. reported_issues (Admin & User Support)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.reported_issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'bug',
    severity VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
    admin_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reported_issues_status ON public.reported_issues (status, created_at DESC);

CREATE TRIGGER trg_reported_issues_updated_at
    BEFORE UPDATE ON public.reported_issues
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 20. platform_announcements (Admin Broadcasts)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.platform_announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    level VARCHAR(20) NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'success', 'warning')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_platform_announcements_active ON public.platform_announcements (is_active, created_at DESC);

-- ============================================================================
-- 21. ai_usage_logs (Aggregated Admin Telemetry — No Private Schedules/Journals)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    feature VARCHAR(80) NOT NULL,
    provider VARCHAR(40) NOT NULL DEFAULT 'rule_engine',
    model VARCHAR(80),
    tokens_used INTEGER NOT NULL DEFAULT 0,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    success BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created_at ON public.ai_usage_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_feature ON public.ai_usage_logs (feature);

-- ============================================================================
-- 22. password_reset_tokens
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON public.password_reset_tokens (user_id);

-- ============================================================================
-- Row Level Security (RLS) Policies — Strict User-Level Isolation
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habit_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habit_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.productivity_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.focus_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reported_issues ENABLE ROW LEVEL SECURITY;

-- Users can only view/update their own user row
CREATE POLICY users_self_isolation ON public.users
    FOR ALL
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- User-owned tables strictly isolated via auth.uid() = user_id
CREATE POLICY user_profiles_isolation ON public.user_profiles
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY user_preferences_isolation ON public.user_preferences
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY habits_isolation ON public.habits
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY habit_completions_isolation ON public.habit_completions
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY daily_schedules_isolation ON public.daily_schedules
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY schedule_activities_isolation ON public.schedule_activities
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY tasks_isolation ON public.tasks
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY goals_isolation ON public.goals
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY reminders_isolation ON public.reminders
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY notifications_isolation ON public.notifications
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY habit_streaks_isolation ON public.habit_streaks
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY achievements_isolation ON public.achievements
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY daily_journals_isolation ON public.daily_journals
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY productivity_reports_isolation ON public.productivity_reports
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY ai_recommendations_isolation ON public.ai_recommendations
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY focus_sessions_isolation ON public.focus_sessions
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY reported_issues_user_isolation ON public.reported_issues
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Public read access for shared catalog tables
ALTER TABLE public.habit_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY habit_categories_read_all ON public.habit_categories
    FOR SELECT USING (TRUE);

ALTER TABLE public.platform_announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_announcements_read_active ON public.platform_announcements
    FOR SELECT USING (is_active = TRUE);

-- ============================================================================
-- Seed Default Habit Categories (9 Defaults from ARCHITECTURE.md)
-- ============================================================================
INSERT INTO public.habit_categories (name, slug, icon, color, description, is_default)
VALUES
    ('Health and Fitness', 'health-and-fitness', 'heart-pulse', '#10b981', 'Physical exercise, nutrition, sleep, and hydration.', TRUE),
    ('Education and Learning', 'education-and-learning', 'book-open', '#3b82f6', 'Reading, courses, skill acquisition, and study sessions.', TRUE),
    ('Career Development', 'career-development', 'briefcase', '#6366f1', 'Networking, portfolio building, and career growth.', TRUE),
    ('Productivity', 'productivity', 'zap', '#f59e0b', 'Deep work, planning, time blocking, and execution.', TRUE),
    ('Mental Wellness', 'mental-wellness', 'brain', '#8b5cf6', 'Meditation, journaling, breathwork, and digital detox.', TRUE),
    ('Personal Development', 'personal-development', 'sparkles', '#ec4899', 'Self-reflection, hobbies, creativity, and growth.', TRUE),
    ('Financial Discipline', 'financial-discipline', 'wallet', '#14b8a6', 'Budgeting, expense tracking, and savings habits.', TRUE),
    ('Daily Lifestyle', 'daily-lifestyle', 'sun', '#f97316', 'Morning/evening routines, tidying, and daily chores.', TRUE),
    ('Spiritual Activities', 'spiritual-activities', 'feather', '#a855f7', 'Prayer, gratitude, mindfulness, and purpose.', TRUE)
ON CONFLICT (slug) DO NOTHING;
