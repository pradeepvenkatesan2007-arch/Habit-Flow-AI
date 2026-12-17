import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import {
  Sparkles,
  Flame,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  CheckSquare,
  Bell,
  Target,
  Send,
  ArrowRight,
  Trophy,
  Quote,
  RefreshCw,
  Zap,
  TrendingUp,
} from 'lucide-react'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
  EmptyState,
  ErrorBanner,
  SkeletonCard,
} from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import {
  analyticsApi,
  schedulesApi,
  habitsApi,
  tasksApi,
  notificationsApi,
  wellnessApi,
  aiApi,
  extractApiError,
} from '../lib/api'
import {
  formatTime12h,
  extractArray,
  getCategoryStyle,
  getPriorityStyle,
} from '../lib/formatters'

function getGreeting(hour) {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function DashboardPage() {
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const { isDark } = useTheme()
  const { success, error: toastError } = useToast()

  const [now, setNow] = useState(() => new Date())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [dashboard, setDashboard] = useState(null)
  const [schedule, setSchedule] = useState(null)
  const [habits, setHabits] = useState([])
  const [tasks, setTasks] = useState([])
  const [reminders, setReminders] = useState([])
  const [goals, setGoals] = useState([])
  const [gamification, setGamification] = useState(null)

  const [aiInput, setAiInput] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiReply, setAiReply] = useState(null)

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [dashRes, schedRes, habRes, taskRes, remRes, goalRes, gamRes] = await Promise.all([
        analyticsApi.getDashboard().catch(() => null),
        schedulesApi.getToday().catch(() => null),
        habitsApi.list().catch(() => []),
        tasksApi.list().catch(() => []),
        notificationsApi.listReminders().catch(() => []),
        wellnessApi.listGoals().catch(() => []),
        habitsApi.getGamification().catch(() => null),
      ])

      if (!dashRes && !schedRes && !habRes?.length && !taskRes?.length) {
        await analyticsApi.getDashboard()
      }

      setDashboard(dashRes)
      setSchedule(schedRes)
      setHabits(extractArray(habRes, ['habits', 'items']))
      setTasks(extractArray(taskRes, ['tasks', 'items']))
      setReminders(extractArray(remRes, ['reminders', 'items']))
      setGoals(extractArray(goalRes, ['goals', 'items']))
      setGamification(gamRes)
    } catch (err) {
      setError(extractApiError(err, 'Unable to load dashboard workspace.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const handleToggleHabit = async (habit) => {
    const nextStatus = habit.completed_today ? 'skipped' : 'completed'
    try {
      const res = await habitsApi.complete(habit.id, { status: nextStatus })
      setHabits((prev) =>
        prev.map((h) =>
          h.id === habit.id
            ? {
                ...h,
                completed_today: nextStatus === 'completed',
                today_status: nextStatus,
                current_streak: res?.habit?.current_streak ?? res?.current_streak ?? h.current_streak,
              }
            : h
        )
      )
      if (nextStatus === 'completed') {
        const xpMsg = res?.xp_earned ? `+${res.xp_earned} XP earned!` : 'Keep up the momentum!'
        success(`Completed "${habit.name}"`, xpMsg)
      }
      Promise.all([
        analyticsApi.getDashboard().catch(() => null),
        habitsApi.getGamification().catch(() => null),
      ]).then(([d, g]) => {
        if (d) setDashboard(d)
        if (g) setGamification(g)
      })
    } catch (err) {
      toastError('Could not update habit', extractApiError(err))
    }
  }

  const handleToggleActivityStatus = async (activity) => {
    const nextStatus = activity.status === 'completed' ? 'pending' : 'completed'
    try {
      const updated = await schedulesApi.updateActivity(activity.id, { status: nextStatus })
      setSchedule((prev) => {
        if (!prev) return prev
        const activities = (prev.activities || []).map((a) =>
          a.id === activity.id ? { ...a, ...(updated || {}), status: nextStatus } : a
        )
        return { ...prev, activities }
      })
      if (nextStatus === 'completed') {
        success('Activity completed', activity.title)
      }
    } catch (err) {
      toastError('Failed to update activity', extractApiError(err))
    }
  }

  const handleCompleteTask = async (task) => {
    try {
      await tasksApi.complete(task.id)
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: 'completed' } : t)))
      success('Task completed', `${task.title} (+15 XP)`)
      analyticsApi.getDashboard().then((d) => d && setDashboard(d)).catch(() => {})
    } catch (err) {
      toastError('Could not complete task', extractApiError(err))
    }
  }

  const handleQuickAiAsk = async (e) => {
    e.preventDefault()
    if (!aiInput.trim() || aiLoading) return
    setAiLoading(true)
    try {
      const res = await aiApi.chat({ message: aiInput.trim() })
      setAiReply(res)
      setAiInput('')
    } catch (err) {
      toastError('AI Assistant unavailable', extractApiError(err))
    } finally {
      setAiLoading(false)
    }
  }

  const displayName = profile?.full_name || user?.full_name || user?.email?.split('@')[0] || 'Friend'
  const activities = schedule?.activities || []
  const completedActivities = activities.filter((a) => a.status === 'completed').length
  const completedHabits = habits.filter((h) => h.completed_today).length
  const pendingTasks = tasks.filter((t) => t.status !== 'completed')
  const completedTasksCount = tasks.filter((t) => t.status === 'completed').length

  const totalItemsToday = activities.length + habits.length + tasks.length
  const completedItemsToday = completedActivities + completedHabits + completedTasksCount
  const computedProgress = Math.round(
    dashboard?.today_completion_percent ??
      dashboard?.today_progress_percent ??
      (totalItemsToday > 0 ? (completedItemsToday / totalItemsToday) * 100 : 0)
  )

  const currentStreak = dashboard?.current_streak ?? gamification?.current_streak ?? 0
  const longestStreak = dashboard?.longest_streak ?? gamification?.longest_streak ?? currentStreak
  const xpPoints = dashboard?.xp_points ?? gamification?.xp_points ?? 0
  const level = dashboard?.level ?? gamification?.level ?? 1
  const levelPercent = gamification?.level_progress_percent ?? (xpPoints % 100 || (xpPoints > 0 ? 100 : 12))
  const productivityScore = Math.round(
    dashboard?.productivity_score ?? gamification?.productivity_score ?? computedProgress
  )

  const weeklyChartData = dashboard?.weekly_chart || []
  const activeReminders = (dashboard?.upcoming_reminders || reminders).filter((r) => r.is_enabled !== false)
  const activeGoals = (dashboard?.goals_progress || dashboard?.goal_progress || goals).filter(
    (g) => g.status !== 'completed'
  )

  // Safe extraction for { quote, author } object or string
  const rawQuote = dashboard?.motivational_quote ?? dashboard?.motivational_message
  const quoteText =
    typeof rawQuote === 'string'
      ? rawQuote
      : rawQuote?.quote || 'Consistency compounds silently — every completed block builds momentum.'
  const quoteAuthor = typeof rawQuote === 'object' && rawQuote?.author ? rawQuote.author : null

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <SkeletonCard lines={6} className="lg:col-span-2" />
          <SkeletonCard lines={6} />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onRetry={loadDashboard} />}

      {/* 1. Welcome Hero + 2. Live Date & Time + 12. Motivational Quote */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#6C4CF1] via-[#3B82F6] to-[#6366F1] text-white p-6 sm:p-8 shadow-xl shadow-[#6C4CF1]/25"
      >
        <div className="absolute -right-12 -top-12 w-72 h-72 rounded-full bg-[#EC4899]/25 blur-3xl pointer-events-none" />
        <div className="absolute left-1/3 -bottom-16 w-64 h-64 rounded-full bg-[#06B6D4]/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/20 border border-white/25 px-3.5 py-1 text-xs font-semibold backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>{profile?.occupation ? `${profile.occupation} Workspace` : 'Personalized Command Center'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {getGreeting(now.getHours())}, {displayName} ✨
            </h1>
            <div className="text-sm sm:text-base text-blue-50/95 flex items-start gap-2 pt-0.5">
              <Quote className="w-4 h-4 shrink-0 mt-1 text-pink-200" />
              <div>
                <p className="italic">&ldquo;{quoteText}&rdquo;</p>
                {quoteAuthor && <p className="text-xs text-blue-100/80 font-semibold mt-0.5">— {quoteAuthor}</p>}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0">
            <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 px-4 py-3 text-left lg:text-right shadow-lg">
              <div className="text-xs font-semibold text-blue-100 uppercase tracking-wider">
                {now.toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold font-mono tracking-tight mt-0.5">
                {now.toLocaleTimeString(undefined, {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:bg-white/25 bg-white/15 border border-white/20 px-3.5 py-1.5 rounded-xl transition-all"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh workspace
            </button>
          </div>
        </div>
      </motion.div>

      {/* 4 Gradient Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Daily Progress */}
        <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.18 }}>
          <Card className="rounded-3xl overflow-hidden border-[#3B82F6]/20 dark:border-blue-800/40 bg-gradient-to-br from-[#EFF6FF] via-white to-[#F1EDFF] dark:from-slate-900 dark:to-blue-950/30 shadow-md shadow-[#3B82F6]/10">
            <CardContent className="pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-blue-300">
                  Daily Progress
                </span>
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#3B82F6] to-[#6C4CF1] text-white flex items-center justify-center shadow-sm shadow-[#3B82F6]/30">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{computedProgress}%</span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {completedItemsToday}/{totalItemsToday || 0} done
                </span>
              </div>
              <div className="mt-3 h-2.5 w-full rounded-full bg-blue-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] to-[#6C4CF1] transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, computedProgress))}%` }}
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* 2. Current Streak */}
        <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.18 }}>
          <Card className="rounded-3xl overflow-hidden border-[#F59E0B]/25 dark:border-amber-800/40 bg-gradient-to-br from-amber-50 via-white to-[#FDF2F8] dark:from-slate-900 dark:to-amber-950/20 shadow-md shadow-[#F59E0B]/10">
            <CardContent className="pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#F59E0B] dark:text-amber-300">
                  Current Streak
                </span>
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#F59E0B] to-[#EC4899] text-white flex items-center justify-center shadow-sm shadow-[#F59E0B]/30">
                  <Flame className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{currentStreak}</span>
                <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">days</span>
              </div>
              <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
                Best streak: <span className="font-bold text-[#EC4899] dark:text-pink-400">{longestStreak} days</span>
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* 3. XP & Level */}
        <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.18 }}>
          <Card className="rounded-3xl overflow-hidden border-[#6C4CF1]/25 dark:border-purple-800/40 bg-gradient-to-br from-[#F1EDFF] via-white to-[#FDF2F8] dark:from-slate-900 dark:to-purple-950/30 shadow-md shadow-[#6C4CF1]/10">
            <CardContent className="pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#6C4CF1] dark:text-purple-300">
                  XP & Level
                </span>
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#6C4CF1] to-[#EC4899] text-white flex items-center justify-center shadow-sm shadow-[#6C4CF1]/30">
                  <Trophy className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white">Lv. {level}</span>
                <span className="text-sm font-bold text-[#6C4CF1] dark:text-purple-400">{xpPoints} XP</span>
              </div>
              <div className="mt-3 h-2.5 w-full rounded-full bg-purple-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#6C4CF1] to-[#EC4899] transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(8, levelPercent))}%` }}
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* 4. Productivity Score */}
        <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.18 }}>
          <Card className="rounded-3xl overflow-hidden border-[#10B981]/25 dark:border-emerald-800/40 bg-gradient-to-br from-[#ECFDF5] via-white to-cyan-50 dark:from-slate-900 dark:to-emerald-950/25 shadow-md shadow-[#10B981]/10">
            <CardContent className="pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#10B981] dark:text-emerald-300">
                  Productivity Score
                </span>
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#10B981] to-[#06B6D4] text-white flex items-center justify-center shadow-sm shadow-[#10B981]/30">
                  <Zap className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{productivityScore}</span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">/ 100</span>
              </div>
              <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-bold text-[#06B6D4] dark:text-cyan-400">{pendingTasks.length}</span> pending task{pendingTasks.length === 1 ? '' : 's'}
              </p>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Main Grid: Today's Schedule + Daily Habit Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 rounded-3xl overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-[#EFF6FF]/80 to-[#F1EDFF]/60 dark:from-blue-950/30 dark:to-purple-950/20 border-b border-slate-100 dark:border-slate-800/80 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#6C4CF1] text-white flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
                </span>
                Today&apos;s Personalized Schedule
              </CardTitle>
              <CardDescription className="mt-1">
                {schedule?.mode ? `${schedule.mode.charAt(0).toUpperCase() + schedule.mode.slice(1)} mode` : 'Daily timeline'}{' '}
                {schedule?.summary ? `· ${schedule.summary}` : ''}
              </CardDescription>
            </div>
            <Link to="/schedule">
              <Button variant="secondary" size="sm">
                Full Calendar <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {activities.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No schedule blocks for today yet"
                description="Generate your personalized AI schedule in seconds based on your wake, work, and goal preferences."
                actionLabel="Open Schedule"
                onAction={() => navigate('/schedule')}
              />
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {activities.map((act) => {
                  const done = act.status === 'completed'
                  const catStyle = getCategoryStyle(act.category)
                  const pStyle = getPriorityStyle(act.priority)
                  return (
                    <div
                      key={act.id}
                      className={`flex items-center gap-3 p-3.5 rounded-2xl border transition-all ${
                        done
                          ? 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200/60 dark:border-slate-800/60 opacity-75'
                          : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-[#3B82F6]/50 hover:shadow-sm'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleActivityStatus(act)}
                        className="shrink-0 text-slate-400 hover:text-[#10B981] transition-colors"
                        aria-label={`Toggle ${act.title}`}
                      >
                        {done ? (
                          <CheckCircle2 className="w-5 h-5 text-[#10B981]" />
                        ) : (
                          <Circle className="w-5 h-5" />
                        )}
                      </button>
                      <div
                        className="w-1.5 h-10 rounded-full shrink-0"
                        style={{ backgroundColor: act.color || catStyle.hex }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-sm font-bold truncate ${
                              done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {act.title}
                          </span>
                          {act.category && (
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${catStyle.pill}`}>
                              {act.category}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
                          <Clock className="w-3.5 h-3.5 text-[#3B82F6]" />
                          <span className="font-medium">
                            {formatTime12h(act.start_time)} – {formatTime12h(act.end_time)}
                          </span>
                          {act.duration_minutes ? <span>({act.duration_minutes}m)</span> : null}
                        </div>
                      </div>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${pStyle.pill}`}>
                        {pStyle.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Daily Habit Checklist */}
        <Card className="lg:col-span-5 rounded-3xl overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-amber-50/80 to-[#FDF2F8]/70 dark:from-amber-950/25 dark:to-pink-950/20 border-b border-slate-100 dark:border-slate-800/80 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#EC4899] text-white flex items-center justify-center">
                  <Flame className="w-4 h-4" />
                </span>
                Daily Habit Checklist
              </CardTitle>
              <CardDescription className="mt-1">
                {completedHabits} of {habits.length} habits checked off today
              </CardDescription>
            </div>
            <Link to="/habits">
              <Button variant="secondary" size="sm">
                Manage <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {habits.length === 0 ? (
              <EmptyState
                icon={Flame}
                title="No habits yet"
                description="Create your first habit or ask the AI Assistant to suggest habits aligned with your goals."
              />
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {habits.map((habit) => {
                  const done = Boolean(habit.completed_today)
                  const catStyle = getCategoryStyle(habit.category?.name)
                  return (
                    <div
                      key={habit.id}
                      onClick={() => handleToggleHabit(habit)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          handleToggleHabit(habit)
                        }
                      }}
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                        done
                          ? 'bg-[#ECFDF5]/80 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-[#F59E0B]/50 hover:shadow-sm'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {done ? (
                          <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: habit.category?.color || catStyle.hex }}
                            />
                            <p
                              className={`text-sm font-bold truncate ${
                                done
                                  ? 'text-emerald-800 dark:text-emerald-200 line-through'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {habit.name}
                            </p>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {habit.preferred_time ? formatTime12h(habit.preferred_time) : 'Anytime'} ·{' '}
                            {habit.duration_minutes || 15}m
                          </p>
                        </div>
                      </div>
                      <Badge tone={habit.current_streak > 0 ? 'warning' : 'neutral'}>
                        🔥 {habit.current_streak || 0}d
                      </Badge>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Weekly Recharts Chart + Embedded AI Coach */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 rounded-3xl overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-cyan-50/80 to-[#EFF6FF]/70 dark:from-cyan-950/25 dark:to-blue-950/20 border-b border-slate-100 dark:border-slate-800/80 pb-4">
            <div>
              <CardTitle>Weekly Progress Trend</CardTitle>
              <CardDescription>Habit completion rate (%) over the past 7 days</CardDescription>
            </div>
            <Link to="/analytics">
              <Button variant="ghost" size="sm">
                Detailed Analytics <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {weeklyChartData.length === 0 ? (
              <EmptyState
                title="Progress data is building"
                description="Complete habits or schedule blocks today to populate your 7-day trend chart."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklyChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="dashColorfulArea" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="5%" stopColor="#6C4CF1" stopOpacity={0.45} />
                        <stop offset="50%" stopColor="#3B82F6" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                    <XAxis
                      dataKey="day_label"
                      tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }}
                    />
                    <YAxis tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#64748b' }} domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isDark ? '#334155' : '#e2e8f0',
                        borderRadius: '14px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="completion_rate"
                      name="Completion %"
                      stroke="#6C4CF1"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#dashColorfulArea)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Embedded AI Personal Assistant */}
        <Card className="lg:col-span-5 rounded-3xl overflow-hidden flex flex-col border-[#EC4899]/20 dark:border-pink-800/40">
          <CardHeader className="bg-gradient-to-r from-[#F1EDFF] to-[#FDF2F8] dark:from-purple-950/35 dark:to-pink-950/25 border-b border-purple-100/80 dark:border-slate-800 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#EC4899] to-[#6C4CF1] text-white flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </span>
                AI Personal Coach
              </CardTitle>
              <CardDescription className="mt-1">Ask to adjust your schedule or get quick coaching</CardDescription>
            </div>
            <Link to="/assistant">
              <Button variant="secondary" size="sm">
                Full Chat
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between gap-4 pt-4">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'I have an exam tomorrow, add study time',
                  'How should I use my free time today?',
                  'Suggest a quick win for right now',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setAiInput(prompt)}
                    className="text-xs font-medium px-3 py-1.5 rounded-xl bg-[#F1EDFF]/80 dark:bg-purple-950/40 hover:bg-[#6C4CF1] hover:text-white text-[#5B3CE0] dark:text-purple-200 border border-purple-200/70 dark:border-purple-800/50 transition-colors text-left"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {aiReply && (
                <div className="rounded-2xl border border-pink-200/80 dark:border-pink-800/50 bg-gradient-to-br from-[#F1EDFF]/70 to-[#FDF2F8]/80 dark:from-purple-950/30 dark:to-pink-950/20 p-3.5 text-sm text-slate-800 dark:text-slate-200 space-y-2">
                  <p className="leading-relaxed whitespace-pre-line">{aiReply.reply || aiReply.message}</p>
                  {(aiReply.proposed_changes || aiReply.recommendations?.length > 0) && (
                    <Link
                      to="/assistant"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#6C4CF1] dark:text-purple-300 hover:underline"
                    >
                      Review & Approve proposed schedule changes <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              )}
            </div>

            <form onSubmit={handleQuickAiAsk} className="flex items-center gap-2 pt-2">
              <input
                type="text"
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="Ask your AI Coach..."
                className="saas-input flex-1"
              />
              <Button
                type="submit"
                loading={aiLoading}
                disabled={!aiInput.trim()}
                className="bg-gradient-to-r from-[#6C4CF1] to-[#EC4899] hover:opacity-95"
              >
                <Send className="w-4 h-4" />
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Task Overview + Upcoming Reminders + Goal Progress */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {/* Task Overview */}
        <Card className="rounded-3xl overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-[#ECFDF5]/80 to-teal-50/60 dark:from-emerald-950/25 dark:to-teal-950/20 border-b border-slate-100 dark:border-slate-800/80 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#10B981] to-[#14B8A6] text-white flex items-center justify-center">
                  <CheckSquare className="w-4 h-4" />
                </span>
                Task Overview
              </CardTitle>
              <CardDescription className="mt-1">{pendingTasks.length} pending</CardDescription>
            </div>
            <Link to="/tasks">
              <Button variant="ghost" size="sm">
                All Tasks <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {pendingTasks.length === 0 ? (
              <EmptyState title="All tasks cleared!" description="Add a new task or let AI reschedule pending priorities." />
            ) : (
              <div className="space-y-2">
                {pendingTasks.slice(0, 5).map((task) => {
                  const pStyle = getPriorityStyle(task.priority)
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-[#10B981]/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => handleCompleteTask(task)}
                        className="flex items-center gap-2.5 min-w-0 text-left group"
                      >
                        <Circle className="w-4 h-4 text-slate-400 group-hover:text-[#10B981] shrink-0" />
                        <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                          {task.title}
                        </span>
                      </button>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${pStyle.pill}`}>
                        {pStyle.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Reminders */}
        <Card className="rounded-3xl overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-orange-50/80 to-amber-50/60 dark:from-orange-950/25 dark:to-amber-950/20 border-b border-slate-100 dark:border-slate-800/80 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F97316] to-[#F59E0B] text-white flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </span>
                Upcoming Reminders
              </CardTitle>
              <CardDescription className="mt-1">{activeReminders.length} active reminder(s)</CardDescription>
            </div>
            <Link to="/notifications">
              <Button variant="ghost" size="sm">
                Manage <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {activeReminders.length === 0 ? (
              <EmptyState title="No active reminders" description="Configure morning, evening, or water reminders in Notifications." />
            ) : (
              <div className="space-y-2">
                {activeReminders.slice(0, 5).map((rem, idx) => (
                  <div
                    key={rem.id || idx}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {rem.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {rem.reminder_type || 'reminder'} · {rem.channel || 'browser'}
                      </p>
                    </div>
                    <Badge tone="warning">{formatTime12h(rem.trigger_time)}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Goal Progress */}
        <Card className="md:col-span-2 xl:col-span-1 rounded-3xl overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-[#FDF2F8]/80 to-[#F1EDFF]/70 dark:from-pink-950/25 dark:to-purple-950/20 border-b border-slate-100 dark:border-slate-800/80 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#EC4899] to-[#F43F5E] text-white flex items-center justify-center">
                  <Target className="w-4 h-4" />
                </span>
                Goal Progress
              </CardTitle>
              <CardDescription className="mt-1">Short & long-term milestones</CardDescription>
            </div>
            <Link to="/wellness">
              <Button variant="ghost" size="sm">
                Goals <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            {activeGoals.length === 0 ? (
              <EmptyState title="No active goals" description="Set a short-term or long-term goal in the Wellness workspace." />
            ) : (
              <div className="space-y-3.5">
                {activeGoals.slice(0, 4).map((goal) => (
                  <div key={goal.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {goal.title}
                      </span>
                      <span className="text-xs font-extrabold text-[#EC4899] dark:text-pink-400">
                        {goal.progress_percent ?? 0}%
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#EC4899] via-[#6C4CF1] to-[#3B82F6] transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, goal.progress_percent ?? 0))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
