import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Flame,
  Plus,
  CheckCircle2,
  Circle,
  Trophy,
  Award,
  Lock,
  Sparkles,
  Edit3,
  Trash2,
  Clock,
  Bell,
  Heart,
  SkipForward,
  CalendarRange,
} from 'lucide-react'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Input,
  Textarea,
  Select,
  Toggle,
  Badge,
  Modal,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from '../components/ui'
import { habitsApi, analyticsApi, extractApiError } from '../lib/api'
import { useToast } from '../context/ToastContext'
import {
  toLocalDateString,
  formatTime12h,
  extractArray,
  getCategoryStyle,
  getWeekDates,
  parseDateString,
} from '../lib/formatters'

const WEEKDAYS = [
  { idx: 0, label: 'Mon' },
  { idx: 1, label: 'Tue' },
  { idx: 2, label: 'Wed' },
  { idx: 3, label: 'Thu' },
  { idx: 4, label: 'Fri' },
  { idx: 5, label: 'Sat' },
  { idx: 6, label: 'Sun' },
]

const EMPTY_HABIT_FORM = {
  name: '',
  description: '',
  category_id: '',
  start_date: toLocalDateString(),
  frequency_type: 'daily',
  target_frequency: 1,
  custom_days: [0, 1, 2, 3, 4],
  preferred_time: '08:00',
  duration_minutes: 20,
  reminder_enabled: true,
  reminder_time: '08:00',
}

export function HabitsPage() {
  const { success, error: toastError, info } = useToast()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [categories, setCategories] = useState([])
  const [habits, setHabits] = useState([])
  const [gamification, setGamification] = useState(null)
  const [dailySeries30d, setDailySeries30d] = useState([])

  const [selectedCategoryId, setSelectedCategoryId] = useState('all')
  const [burstHabitId, setBurstHabitId] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingHabit, setEditingHabit] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(EMPTY_HABIT_FORM)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [catRes, habRes, gamRes, detRes] = await Promise.all([
        habitsApi.getCategories().catch(() => []),
        habitsApi.list(),
        habitsApi.getGamification().catch(() => null),
        analyticsApi.getDetailed('30d').catch(() => null),
      ])
      setCategories(extractArray(catRes, ['categories', 'items']))
      setHabits(extractArray(habRes, ['habits', 'items']))
      setGamification(gamRes)
      setDailySeries30d(detRes?.daily_series || [])
    } catch (err) {
      setError(extractApiError(err, 'Failed to load habits and gamification data.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredHabits = useMemo(() => {
    if (selectedCategoryId === 'all') return habits
    return habits.filter((h) => String(h.category_id) === String(selectedCategoryId))
  }, [habits, selectedCategoryId])

  const openCreateModal = () => {
    setEditingHabit(null)
    setForm({
      ...EMPTY_HABIT_FORM,
      category_id: categories[0]?.id || '',
    })
    setModalOpen(true)
  }

  const openEditModal = (habit) => {
    setEditingHabit(habit)
    let customDays = habit.custom_days || habit.custom_days_json || [0, 1, 2, 3, 4]
    if (typeof customDays === 'string') {
      try {
        customDays = JSON.parse(customDays)
      } catch {
        customDays = [0, 1, 2, 3, 4]
      }
    }
    setForm({
      name: habit.name || '',
      description: habit.description || '',
      category_id: habit.category_id || categories[0]?.id || '',
      start_date: String(habit.start_date || toLocalDateString()).slice(0, 10),
      frequency_type: habit.frequency_type || 'daily',
      target_frequency: habit.target_frequency || 1,
      custom_days: Array.isArray(customDays) ? customDays : [0, 1, 2, 3, 4],
      preferred_time: habit.preferred_time || '08:00',
      duration_minutes: habit.duration_minutes || 20,
      reminder_enabled: habit.reminder_enabled !== false,
      reminder_time: habit.reminder_time || habit.preferred_time || '08:00',
    })
    setModalOpen(true)
  }

  const toggleCustomDay = (dayIdx) => {
    setForm((f) => {
      const exists = f.custom_days.includes(dayIdx)
      const next = exists ? f.custom_days.filter((d) => d !== dayIdx) : [...f.custom_days, dayIdx].sort()
      return { ...f, custom_days: next }
    })
  }

  const handleSaveHabit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    setSaving(true)
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      category_id: form.category_id || null,
      start_date: form.start_date,
      frequency_type: form.frequency_type,
      target_frequency: Number(form.target_frequency) || 1,
      custom_days: form.frequency_type === 'custom' ? form.custom_days : [],
      custom_days_json: form.frequency_type === 'custom' ? form.custom_days : [],
      preferred_time: form.preferred_time || null,
      duration_minutes: Number(form.duration_minutes) || 20,
      reminder_enabled: Boolean(form.reminder_enabled),
      reminder_time: form.reminder_enabled ? form.reminder_time || form.preferred_time : null,
    }
    try {
      if (editingHabit) {
        await habitsApi.update(editingHabit.id, payload)
        success('Habit updated', payload.name)
      } else {
        await habitsApi.create(payload)
        success('Habit created', `${payload.name} added to your daily flow.`)
      }
      setModalOpen(false)
      await loadData()
    } catch (err) {
      toastError('Could not save habit', extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteHabit = async (habit) => {
    try {
      await habitsApi.delete(habit.id)
      success('Habit deleted', habit.name)
      setModalOpen(false)
      await loadData()
    } catch (err) {
      toastError('Delete failed', extractApiError(err))
    }
  }

  const handleCompleteHabit = async (habit, status = 'completed') => {
    try {
      const res = await habitsApi.complete(habit.id, {
        date: toLocalDateString(),
        status,
        duration_actual_minutes: habit.duration_minutes || 20,
      })
      if (status === 'completed') {
        setBurstHabitId(habit.id)
        setTimeout(() => setBurstHabitId(null), 900)
        const unlocked = res?.newly_unlocked_badges || res?.unlocked_achievements || []
        const xpNote = res?.xp_earned ? `+${res.xp_earned} XP earned!` : 'Progress saved!'
        success(`Checked off "${habit.name}"`, xpNote)
        if (Array.isArray(unlocked) && unlocked.length > 0) {
          info('Achievement Unlocked!', unlocked.map((b) => b.title || b.name).join(', '))
        }
      } else {
        info(`Marked "${habit.name}" as ${status}`, 'Compassionate streak intact — zero XP penalty.')
      }
      await loadData()
    } catch (err) {
      toastError('Action failed', extractApiError(err))
    }
  }

  const categoryMap = useMemo(() => {
    const map = {}
    categories.forEach((c) => {
      map[c.id] = c
    })
    return map
  }, [categories])

  const globalStreak = gamification?.current_streak ?? 0
  const longestStreak = gamification?.longest_streak ?? 0
  const xpPoints = gamification?.xp_points ?? 0
  const level = gamification?.level ?? 1
  const xpIntoLevel = gamification?.xp_progress_in_level ?? xpPoints % 100
  const xpNextTarget = (gamification?.xp_progress_in_level ?? 0) + (gamification?.xp_to_next_level ?? 100)
  const levelPercent =
    gamification?.level_progress_percent ??
    Math.min(100, Math.round((xpIntoLevel / Math.max(1, xpNextTarget)) * 100))

  const badges = useMemo(() => {
    if (Array.isArray(gamification?.badges)) return gamification.badges
    const unlocked = extractArray(gamification?.unlocked_badges || gamification?.achievements, ['items'])
    const locked = extractArray(gamification?.locked_badges, ['items'])
    return [
      ...unlocked.map((b) => ({ ...b, unlocked: true })),
      ...locked.map((b) => ({ ...b, unlocked: false })),
    ]
  }, [gamification])

  const completedTodayCount = habits.filter((h) => h.completed_today).length
  const todayStr = toLocalDateString()
  const weekDates = useMemo(() => getWeekDates(todayStr), [todayStr])
  const seriesMap = useMemo(() => {
    const m = {}
    dailySeries30d.forEach((d) => {
      m[d.date] = d
    })
    return m
  }, [dailySeries30d])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F59E0B] to-[#EC4899] text-white flex items-center justify-center shadow-lg shadow-[#F59E0B]/25">
            <Flame className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Habits & Gamification
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Color-coded routines, compassionate streaks, XP leveling, and consistency heatmaps.
            </p>
          </div>
        </div>
        <Button
          onClick={openCreateModal}
          className="bg-gradient-to-r from-[#F59E0B] to-[#EC4899] hover:opacity-95"
        >
          <Plus className="w-4 h-4" />
          New Habit
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {/* Compassionate Streak + XP & Level Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="rounded-3xl bg-gradient-to-br from-amber-50 via-white to-[#FDF2F8] dark:from-amber-950/30 dark:to-slate-900 border-[#F59E0B]/30 dark:border-amber-800/40 shadow-md shadow-[#F59E0B]/10">
          <CardContent className="pt-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#F59E0B] dark:text-amber-300">
                Compassionate Streak
              </span>
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#EC4899] text-white flex items-center justify-center">
                <Heart className="w-4 h-4" />
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{globalStreak}</span>
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">days active</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Longest streak: <strong className="text-[#EC4899] dark:text-pink-400">{longestStreak} days</strong>. Rest days never erase XP — restart anytime without guilt.
            </p>
          </CardContent>
        </Card>

        <Card className="md:col-span-2 rounded-3xl bg-gradient-to-br from-[#F1EDFF]/80 via-white to-[#EFF6FF]/70 dark:from-purple-950/25 dark:to-slate-900 border-[#6C4CF1]/25 dark:border-purple-800/40 shadow-md shadow-[#6C4CF1]/10">
          <CardContent className="pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#6C4CF1] to-[#EC4899] text-white flex items-center justify-center shadow-sm shadow-[#6C4CF1]/30">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Level {level} · {xpPoints} Total XP
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {completedTodayCount} of {habits.length} habits completed today
                  </p>
                </div>
              </div>
              <Badge tone="purple">{levelPercent}% to Level {level + 1}</Badge>
            </div>
            <div className="h-3 w-full rounded-full bg-purple-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#6C4CF1] via-[#EC4899] to-[#F59E0B] transition-all duration-500"
                style={{ width: `${Math.max(4, levelPercent)}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 9 Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategoryId('all')}
          className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
            selectedCategoryId === 'all'
              ? 'bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6] text-white border-transparent shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          All Categories ({habits.length})
        </button>
        {categories.map((cat) => {
          const active = String(selectedCategoryId) === String(cat.id)
          const count = habits.filter((h) => String(h.category_id) === String(cat.id)).length
          const style = getCategoryStyle(cat.name)
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                active
                  ? `bg-gradient-to-r ${style.gradient} text-white border-transparent shadow-sm`
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: active ? '#ffffff' : style.hex }}
              />
              <span>{cat.name}</span>
              <span className="opacity-75">({count})</span>
            </button>
          )
        })}
      </div>

      {/* Habit Cards */}
      {loading ? (
        <LoadingSpinner label="Loading your habits..." />
      ) : filteredHabits.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title={selectedCategoryId === 'all' ? 'No habits created yet' : 'No habits in this category'}
          description="Create your first personalized habit with custom frequency, duration, and reminder triggers."
          actionLabel="Create Habit"
          onAction={openCreateModal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredHabits.map((habit) => {
            const cat = habit.category || categoryMap[habit.category_id]
            const catStyle = getCategoryStyle(cat?.name || '')
            const done = Boolean(habit.completed_today)
            const skipped = habit.today_status === 'skipped'
            const isBursting = burstHabitId === habit.id
            return (
              <motion.div
                key={habit.id}
                whileHover={{ y: -2 }}
                animate={isBursting ? { scale: [1, 1.03, 1] } : {}}
                transition={{ duration: 0.25 }}
              >
                <Card
                  className={`rounded-3xl overflow-hidden transition-all ${
                    done
                      ? 'border-[#10B981]/60 dark:border-emerald-800/70 bg-gradient-to-br from-[#ECFDF5]/80 to-white dark:from-emerald-950/25 dark:to-slate-900 shadow-md shadow-[#10B981]/10'
                      : 'hover:shadow-md'
                  }`}
                >
                  <div className={`h-1.5 w-full bg-gradient-to-r ${catStyle.gradient}`} />
                  <CardContent className="pt-4 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {cat && (
                            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1.5 ${catStyle.pill}`}>
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: catStyle.hex }}
                              />
                              {cat.name}
                            </span>
                          )}
                          <Badge tone="brand">{habit.frequency_type || 'daily'}</Badge>
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-2 truncate">
                          {habit.name}
                        </h3>
                        {habit.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                            {habit.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(habit)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#6C4CF1] hover:bg-[#F1EDFF] dark:hover:bg-slate-800"
                          title="Edit habit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHabit(habit)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#F43F5E] hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Delete habit"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Clock className="w-3.5 h-3.5 text-[#3B82F6]" />
                        {habit.preferred_time ? formatTime12h(habit.preferred_time) : 'Flexible'} ·{' '}
                        {habit.duration_minutes || 20}m
                      </span>
                      {habit.reminder_enabled && habit.reminder_time && (
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Bell className="w-3.5 h-3.5 text-[#F59E0B]" />
                          {formatTime12h(habit.reminder_time)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2 text-xs">
                        <Badge tone={(habit.current_streak || 0) > 0 ? 'warning' : 'neutral'}>
                          🔥 {habit.current_streak || 0}d streak
                        </Badge>
                        <span className="text-slate-400 font-medium">
                          Best: {habit.longest_streak || 0}d
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!done && !skipped && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleCompleteHabit(habit, 'skipped')}
                            title="Skip mindfully today"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        <motion.button
                          whileTap={{ scale: 0.92 }}
                          type="button"
                          onClick={() => handleCompleteHabit(habit, done ? 'skipped' : 'completed')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                            done
                              ? 'bg-gradient-to-r from-[#10B981] to-[#14B8A6] text-white shadow-sm shadow-[#10B981]/30'
                              : `bg-gradient-to-r ${catStyle.gradient} text-white shadow-sm hover:opacity-95`
                          }`}
                        >
                          {done ? (
                            <>
                              <CheckCircle2 className="w-4 h-4" /> Completed
                            </>
                          ) : (
                            <>
                              <Circle className="w-4 h-4" /> Complete
                            </>
                          )}
                        </motion.button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* Weekly Habit Tracking Grid + Monthly Consistency Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weekly Mon-Sun Tracking Grid */}
        <Card className="lg:col-span-7 rounded-3xl overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-[#EFF6FF]/80 to-[#F1EDFF]/60 dark:from-blue-950/25 dark:to-purple-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarRange className="w-5 h-5 text-[#3B82F6]" />
                Weekly Habit Tracking Matrix
              </CardTitle>
              <CardDescription>Mon–Sun schedule target & today&apos;s check-in status</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4 overflow-x-auto">
            {habits.length === 0 ? (
              <p className="text-xs text-slate-500">Add habits to visualize your weekly matrix.</p>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800">
                    <th className="text-left py-2 pr-3">Habit</th>
                    {weekDates.map((dStr, idx) => (
                      <th
                        key={dStr}
                        className={`py-2 px-1.5 text-center ${
                          dStr === todayStr ? 'text-[#6C4CF1] dark:text-purple-400' : ''
                        }`}
                      >
                        {WEEKDAYS[idx].label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {habits.slice(0, 7).map((h) => {
                    const cat = h.category || categoryMap[h.category_id]
                    const catStyle = getCategoryStyle(cat?.name || '')
                    const customDays = Array.isArray(h.custom_days_json) ? h.custom_days_json : []
                    return (
                      <tr key={h.id}>
                        <td className="py-2.5 pr-3 font-semibold text-slate-800 dark:text-slate-200 max-w-[160px] truncate">
                          {h.name}
                        </td>
                        {weekDates.map((dStr, dayIdx) => {
                          const isToday = dStr === todayStr
                          const isPast = dStr < todayStr
                          const scheduled =
                            h.frequency_type === 'daily' ||
                            (h.frequency_type === 'custom' ? customDays.includes(dayIdx) : dayIdx === 0)
                          const doneToday = isToday && h.completed_today
                          const dayRate = seriesMap[dStr]?.completion_rate || 0
                          const inferredActive = isPast && dayRate > 0 && scheduled

                          return (
                            <td key={dStr} className="py-2.5 px-1.5 text-center">
                              <span
                                title={`${dStr}: ${doneToday ? 'Completed' : scheduled ? 'Scheduled' : 'Rest day'}`}
                                className={`inline-flex w-6 h-6 rounded-lg items-center justify-center transition-all ${
                                  doneToday
                                    ? 'bg-[#10B981] text-white shadow-sm'
                                    : inferredActive
                                    ? 'opacity-80 text-white'
                                    : isToday && scheduled
                                    ? 'border-2 border-dashed border-[#6C4CF1] text-[#6C4CF1]'
                                    : scheduled
                                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                                    : 'bg-transparent text-slate-300 dark:text-slate-700'
                                }`}
                                style={inferredActive ? { backgroundColor: catStyle.hex } : undefined}
                              >
                                {doneToday ? '✓' : scheduled ? '•' : '–'}
                              </span>
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* Monthly Consistency Heatmap */}
        <Card className="lg:col-span-5 rounded-3xl overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-[#ECFDF5]/80 to-cyan-50/70 dark:from-emerald-950/25 dark:to-cyan-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <CardTitle className="text-base">30-Day Consistency Heatmap</CardTitle>
              <CardDescription>Daily habit adherence intensity over the past 30 days</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-4 space-y-3">
            {dailySeries30d.length === 0 ? (
              <p className="text-xs text-slate-500">Complete habits today to begin lighting up your 30-day heatmap.</p>
            ) : (
              <>
                <div className="grid grid-cols-6 sm:grid-cols-10 gap-2">
                  {dailySeries30d.map((day) => {
                    const rate = day.completion_rate || 0
                    const bg =
                      rate >= 80
                        ? 'bg-[#10B981] text-white shadow-sm shadow-[#10B981]/30'
                        : rate >= 40
                        ? 'bg-[#34D399]/75 text-emerald-950 dark:text-white'
                        : rate > 0
                        ? 'bg-[#A7F3D0] dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                    const dayNum = parseDateString(day.date).getDate()
                    return (
                      <div
                        key={day.date}
                        title={`${day.date}: ${rate}% (${day.habits_completed} completed)`}
                        className={`aspect-square rounded-xl flex items-center justify-center text-[11px] font-bold transition-transform hover:scale-105 ${bg}`}
                      >
                        {dayNum}
                      </div>
                    )
                  })}
                </div>
                <div className="flex items-center justify-end gap-2 text-[11px] text-slate-500 pt-1">
                  <span>Less</span>
                  <span className="w-3 h-3 rounded bg-slate-100 dark:bg-slate-800" />
                  <span className="w-3 h-3 rounded bg-[#A7F3D0] dark:bg-emerald-900/60" />
                  <span className="w-3 h-3 rounded bg-[#34D399]/75" />
                  <span className="w-3 h-3 rounded bg-[#10B981]" />
                  <span>100%</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Achievement Badges */}
      <Card className="rounded-3xl overflow-hidden">
        <CardHeader className="bg-gradient-to-r from-[#F1EDFF]/80 to-[#FDF2F8]/80 dark:from-purple-950/25 dark:to-pink-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#6C4CF1]" />
              Achievement Badges
            </CardTitle>
            <CardDescription>
              Unlock milestones by staying consistent with your daily habits
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          {badges.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Complete your first habit to start unlocking achievement badges!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {badges.map((badge, idx) => {
                const isUnlocked = badge.unlocked !== false && Boolean(badge.unlocked_at || badge.unlocked)
                return (
                  <div
                    key={badge.badge_key || badge.key || idx}
                    className={`rounded-2xl border p-4 flex items-start gap-3 transition-all ${
                      isUnlocked
                        ? 'border-[#6C4CF1]/40 dark:border-purple-700 bg-gradient-to-br from-[#F1EDFF] via-white to-[#FDF2F8] dark:from-purple-950/40 dark:to-slate-900 shadow-sm'
                        : 'border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 opacity-65'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isUnlocked
                          ? 'bg-gradient-to-br from-[#6C4CF1] to-[#EC4899] text-white shadow-sm'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isUnlocked ? <Trophy className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {badge.title}
                        </h4>
                        {badge.xp_reward && (
                          <Badge tone={isUnlocked ? 'success' : 'neutral'}>+{badge.xp_reward} XP</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {badge.description}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Habit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingHabit ? 'Edit Habit' : 'Create New Habit'}
        description="Configure your habit schedule, category, and reminder trigger."
      >
        <form onSubmit={handleSaveHabit} className="space-y-4">
          <Input
            label="Habit Name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g., 20-Minute Morning Run"
            required
          />
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            rows={2}
            placeholder="Why this habit matters to you..."
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={form.category_id}
              onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
            <Input
              label="Start Date"
              type="date"
              value={form.start_date}
              onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Frequency"
              value={form.frequency_type}
              onChange={(e) => setForm((f) => ({ ...f, frequency_type: e.target.value }))}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="custom">Custom Days</option>
            </Select>
            <Input
              label="Target per period"
              type="number"
              min={1}
              max={7}
              value={form.target_frequency}
              onChange={(e) => setForm((f) => ({ ...f, target_frequency: e.target.value }))}
            />
          </div>

          {form.frequency_type === 'custom' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                Select Active Days
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((d) => {
                  const active = form.custom_days.includes(d.idx)
                  return (
                    <button
                      key={d.idx}
                      type="button"
                      onClick={() => toggleCustomDay(d.idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                        active
                          ? 'bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6] text-white border-transparent'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {d.label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Preferred Time"
              type="time"
              value={form.preferred_time}
              onChange={(e) => setForm((f) => ({ ...f, preferred_time: e.target.value }))}
            />
            <Input
              label="Duration (minutes)"
              type="number"
              min={5}
              max={240}
              value={form.duration_minutes}
              onChange={(e) => setForm((f) => ({ ...f, duration_minutes: e.target.value }))}
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-3">
            <Toggle
              checked={form.reminder_enabled}
              onChange={(val) => setForm((f) => ({ ...f, reminder_enabled: val }))}
              label="Enable Habit Reminder"
              description="Receive a timely reminder notification"
            />
            {form.reminder_enabled && (
              <Input
                label="Reminder Time"
                type="time"
                value={form.reminder_time}
                onChange={(e) => setForm((f) => ({ ...f, reminder_time: e.target.value }))}
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingHabit ? 'Update Habit' : 'Create Habit'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
