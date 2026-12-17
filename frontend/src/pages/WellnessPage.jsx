import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  HeartHandshake,
  Target,
  BookOpen,
  Timer,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  Circle,
  Play,
  Pause,
  RotateCcw,
  Zap,
  Coffee,
  Smile,
  BatteryCharging,
  Save,
  Droplets,
  Moon,
  Dumbbell,
  Minus,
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
  Badge,
  Modal,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from '../components/ui'
import { wellnessApi, tasksApi, habitsApi, extractApiError } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { toLocalDateString, extractArray } from '../lib/formatters'

const EMPTY_GOAL = {
  title: '',
  description: '',
  term: 'short_term',
  category: 'Personal Development',
  target_date: '',
  progress_percent: 0,
  milestones_json: [],
}

const FOCUS_PRESETS = [
  { key: 'pomodoro', label: 'Pomodoro', minutes: 25, icon: Timer },
  { key: 'deep_work', label: 'Deep Work', minutes: 50, icon: Zap },
  { key: 'break', label: 'Short Break', minutes: 5, icon: Coffee },
]

const MOOD_LEVELS = [
  { score: 3, emoji: '😔', label: 'Low' },
  { score: 5, emoji: '😐', label: 'Okay' },
  { score: 7, emoji: '🙂', label: 'Good' },
  { score: 9, emoji: '😄', label: 'Great' },
  { score: 10, emoji: '🤩', label: 'Thriving' },
]

export function WellnessPage() {
  const { user } = useAuth()
  const { success, error: toastError } = useToast()

  const todayStr = toLocalDateString()
  const trackerStorageKey = `habitflow_wellness_trackers_${user?.id || 'guest'}_${todayStr}`

  const [activeTab, setActiveTab] = useState('goals')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [goals, setGoals] = useState([])
  const [journals, setJournals] = useState([])
  const [focusSessions, setFocusSessions] = useState([])
  const [tasks, setTasks] = useState([])
  const [habits, setHabits] = useState([])

  // Daily Wellness Trackers (Mood synced with Journal; Sleep, Water, Exercise persisted per user & date)
  const [trackers, setTrackers] = useState(() => {
    try {
      const saved = localStorage.getItem(trackerStorageKey)
      if (saved) return JSON.parse(saved)
    } catch {
      // ignore
    }
    return {
      waterGlasses: 4,
      waterTarget: 8,
      sleepHours: 7.5,
      sleepQuality: 85,
      exerciseLogs: [],
    }
  })
  const [exerciseName, setExerciseName] = useState('')
  const [exerciseMins, setExerciseMins] = useState(30)

  useEffect(() => {
    try {
      localStorage.setItem(trackerStorageKey, JSON.stringify(trackers))
    } catch {
      // ignore
    }
  }, [trackerStorageKey, trackers])

  // Goals state
  const [termFilter, setTermFilter] = useState('all')
  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const [editingGoal, setEditingGoal] = useState(null)
  const [goalForm, setGoalForm] = useState(EMPTY_GOAL)
  const [newMilestone, setNewMilestone] = useState('')
  const [savingGoal, setSavingGoal] = useState(false)

  // Journal state
  const [journalForm, setJournalForm] = useState({
    journal_date: todayStr,
    mood_score: 7,
    energy_score: 7,
    gratitude: '',
    wins: '',
    challenges: '',
    reflection: '',
  })
  const [savingJournal, setSavingJournal] = useState(false)

  // Focus timer state
  const [sessionType, setSessionType] = useState('pomodoro')
  const [durationMinutes, setDurationMinutes] = useState(25)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [running, setRunning] = useState(false)
  const [focusTitle, setFocusTitle] = useState('Deep Focus Block')
  const [relatedTaskId, setRelatedTaskId] = useState('')
  const [relatedHabitId, setRelatedHabitId] = useState('')
  const startedAtRef = useRef(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [gRes, jRes, fRes, tRes, hRes] = await Promise.all([
        wellnessApi.listGoals(),
        wellnessApi.listJournals(),
        wellnessApi.listFocusSessions(),
        tasksApi.list().catch(() => []),
        habitsApi.list().catch(() => []),
      ])
      const goalList = extractArray(gRes, ['goals', 'items'])
      const journalList = extractArray(jRes, ['journals', 'items'])
      setGoals(goalList)
      setJournals(journalList)
      setFocusSessions(extractArray(fRes, ['focus_sessions', 'sessions', 'items']))
      setTasks(extractArray(tRes, ['tasks', 'items']))
      setHabits(extractArray(hRes, ['habits', 'items']))

      const todayEntry = journalList.find((j) => String(j.journal_date).slice(0, 10) === todayStr)
      if (todayEntry) {
        setJournalForm({
          journal_date: todayStr,
          mood_score: todayEntry.mood_score ?? 7,
          energy_score: todayEntry.energy_score ?? 7,
          gratitude: todayEntry.gratitude || '',
          wins: todayEntry.wins || '',
          challenges: todayEntry.challenges || '',
          reflection: todayEntry.reflection || '',
        })
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load wellness workspace.'))
    } finally {
      setLoading(false)
    }
  }, [todayStr])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false)
          success('Focus block finished!', 'Click Log Session to save it to your focus history.')
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [running, success])

  // Quick Mood Sync with Daily Journal
  const handleQuickMoodSelect = async (score) => {
    const nextForm = { ...journalForm, journal_date: todayStr, mood_score: score }
    setJournalForm(nextForm)
    try {
      await wellnessApi.saveJournal({
        ...nextForm,
        mood_score: Number(score),
        energy_score: Number(nextForm.energy_score || 7),
      })
      success('Mood updated', `Today's mood logged as ${score}/10.`)
      const jRes = await wellnessApi.listJournals()
      setJournals(extractArray(jRes, ['journals', 'items']))
    } catch (err) {
      toastError('Could not save mood', extractApiError(err))
    }
  }

  const handleAddExercise = (e) => {
    e.preventDefault()
    if (!exerciseName.trim()) return
    const mins = Math.max(5, Number(exerciseMins) || 30)
    setTrackers((prev) => ({
      ...prev,
      exerciseLogs: [
        { id: Date.now(), name: exerciseName.trim(), minutes: mins },
        ...(prev.exerciseLogs || []),
      ],
    }))
    setExerciseName('')
    success('Exercise logged', `${exerciseName.trim()} (${mins} min)`)
  }

  const totalExerciseMinutes = (trackers.exerciseLogs || []).reduce((acc, item) => acc + item.minutes, 0)
  const waterPercent = Math.min(100, Math.round((trackers.waterGlasses / Math.max(1, trackers.waterTarget)) * 100))

  // Goals CRUD
  const openCreateGoal = () => {
    setEditingGoal(null)
    setGoalForm(EMPTY_GOAL)
    setNewMilestone('')
    setGoalModalOpen(true)
  }

  const openEditGoal = (goal) => {
    setEditingGoal(goal)
    const rawMilestones = goal.milestones_json || goal.milestones || []
    setGoalForm({
      title: goal.title || '',
      description: goal.description || '',
      term: goal.term || 'short_term',
      category: goal.category || 'Personal Development',
      target_date: goal.target_date ? String(goal.target_date).slice(0, 10) : '',
      progress_percent: goal.progress_percent ?? 0,
      milestones_json: Array.isArray(rawMilestones) ? rawMilestones : [],
    })
    setNewMilestone('')
    setGoalModalOpen(true)
  }

  const addMilestoneToForm = () => {
    if (!newMilestone.trim()) return
    setGoalForm((f) => ({
      ...f,
      milestones_json: [...f.milestones_json, { title: newMilestone.trim(), completed: false }],
    }))
    setNewMilestone('')
  }

  const handleSaveGoal = async (e) => {
    e.preventDefault()
    if (!goalForm.title.trim()) return
    setSavingGoal(true)
    const payload = {
      title: goalForm.title.trim(),
      description: goalForm.description.trim() || null,
      term: goalForm.term,
      category: goalForm.category,
      target_date: goalForm.target_date || null,
      progress_percent: Number(goalForm.progress_percent) || 0,
      status: Number(goalForm.progress_percent) >= 100 ? 'completed' : 'active',
      milestones_json: goalForm.milestones_json,
    }
    try {
      if (editingGoal) {
        await wellnessApi.updateGoal(editingGoal.id, payload)
        success('Goal updated', payload.title)
      } else {
        await wellnessApi.createGoal(payload)
        success('Goal created', payload.title)
      }
      setGoalModalOpen(false)
      await loadAll()
    } catch (err) {
      toastError('Could not save goal', extractApiError(err))
    } finally {
      setSavingGoal(false)
    }
  }

  const handleProgressSlider = async (goal, nextVal) => {
    const val = Number(nextVal)
    setGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, progress_percent: val } : g)))
    try {
      await wellnessApi.updateGoal(goal.id, {
        progress_percent: val,
        status: val >= 100 ? 'completed' : 'active',
      })
    } catch (err) {
      toastError('Update failed', extractApiError(err))
    }
  }

  const handleToggleMilestone = async (goal, mIdx) => {
    const raw = goal.milestones_json || goal.milestones || []
    const nextMilestones = raw.map((m, i) => (i === mIdx ? { ...m, completed: !m.completed } : m))
    const doneCount = nextMilestones.filter((m) => m.completed).length
    const autoProgress =
      nextMilestones.length > 0 ? Math.round((doneCount / nextMilestones.length) * 100) : goal.progress_percent
    try {
      await wellnessApi.updateGoal(goal.id, {
        milestones_json: nextMilestones,
        progress_percent: autoProgress,
        status: autoProgress >= 100 ? 'completed' : 'active',
      })
      await loadAll()
    } catch (err) {
      toastError('Could not update milestone', extractApiError(err))
    }
  }

  const handleDeleteGoal = async (goal) => {
    try {
      await wellnessApi.deleteGoal(goal.id)
      success('Goal deleted', goal.title)
      await loadAll()
    } catch (err) {
      toastError('Delete failed', extractApiError(err))
    }
  }

  const handleSelectJournalDate = (dateStr) => {
    const match = journals.find((j) => String(j.journal_date).slice(0, 10) === dateStr)
    if (match) {
      setJournalForm({
        journal_date: dateStr,
        mood_score: match.mood_score ?? 7,
        energy_score: match.energy_score ?? 7,
        gratitude: match.gratitude || '',
        wins: match.wins || '',
        challenges: match.challenges || '',
        reflection: match.reflection || '',
      })
    } else {
      setJournalForm({
        journal_date: dateStr,
        mood_score: 7,
        energy_score: 7,
        gratitude: '',
        wins: '',
        challenges: '',
        reflection: '',
      })
    }
  }

  const handleSaveJournal = async (e) => {
    e.preventDefault()
    setSavingJournal(true)
    try {
      await wellnessApi.saveJournal({
        ...journalForm,
        mood_score: Number(journalForm.mood_score),
        energy_score: Number(journalForm.energy_score),
      })
      success('Reflection saved', `Journal recorded for ${journalForm.journal_date}.`)
      await loadAll()
    } catch (err) {
      toastError('Failed to save journal', extractApiError(err))
    } finally {
      setSavingJournal(false)
    }
  }

  // Focus Timer
  const selectPreset = (preset) => {
    setRunning(false)
    setSessionType(preset.key)
    setDurationMinutes(preset.minutes)
    setSecondsLeft(preset.minutes * 60)
    startedAtRef.current = null
  }

  const handleCustomMinutes = (mins) => {
    const clean = Math.min(180, Math.max(1, Number(mins) || 25))
    setRunning(false)
    setDurationMinutes(clean)
    setSecondsLeft(clean * 60)
    startedAtRef.current = null
  }

  const toggleFocusRun = () => {
    if (!startedAtRef.current) startedAtRef.current = new Date().toISOString()
    setRunning((r) => !r)
  }

  const resetFocus = () => {
    setRunning(false)
    setSecondsLeft(durationMinutes * 60)
    startedAtRef.current = null
  }

  const logFocusSession = async (statusOverride) => {
    const elapsedSec = Math.max(60, durationMinutes * 60 - secondsLeft)
    const loggedMins = Math.max(1, Math.round(elapsedSec / 60))
    const status = statusOverride || 'completed'
    try {
      await wellnessApi.createFocusSession({
        title: focusTitle.trim() || 'Focus Session',
        duration_minutes: loggedMins,
        session_type: sessionType,
        related_task_id: relatedTaskId || null,
        related_habit_id: relatedHabitId || null,
        status,
        started_at: startedAtRef.current || new Date().toISOString(),
        ended_at: new Date().toISOString(),
      })
      success('Focus session logged', `Saved ${loggedMins} minutes (${sessionType.replace('_', ' ')}).`)
      resetFocus()
      await loadAll()
    } catch (err) {
      toastError('Failed to log session', extractApiError(err))
    }
  }

  const filteredGoals = useMemo(() => {
    if (termFilter === 'all') return goals
    return goals.filter((g) => g.term === termFilter)
  }, [goals, termFilter])

  const minsDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const secsDisplay = String(secondsLeft % 60).padStart(2, '0')
  const focusProgress = Math.min(
    100,
    Math.max(0, ((durationMinutes * 60 - secondsLeft) / Math.max(1, durationMinutes * 60)) * 100)
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F43F5E] to-[#EC4899] text-white flex items-center justify-center shadow-lg shadow-[#F43F5E]/25">
            <HeartHandshake className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Wellness, Goals & Focus
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Balance mood, sleep, hydration, movement, long-term goals, and mindful focus.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-sm">
          {[
            { id: 'goals', label: 'Personal Goals', icon: Target },
            { id: 'journal', label: 'Daily Journal', icon: BookOpen },
            { id: 'focus', label: 'Focus Timer', icon: Timer },
          ].map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
                  activeTab === t.id
                    ? 'bg-gradient-to-r from-[#EC4899] to-[#8B5CF6] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* 4 Relaxing Pastel Wellness Trackers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Mood Tracker (Pink #FDF2F8 / #EC4899) */}
        <Card className="rounded-3xl bg-gradient-to-br from-[#FDF2F8] to-white dark:from-pink-950/30 dark:to-slate-900 border-[#EC4899]/25 dark:border-pink-800/40">
          <CardContent className="pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#EC4899] dark:text-pink-300">
                Mood Check-In
              </span>
              <Badge tone="purple">{journalForm.mood_score}/10</Badge>
            </div>
            <div className="flex items-center justify-between gap-1">
              {MOOD_LEVELS.map((m) => {
                const active = Math.abs(Number(journalForm.mood_score) - m.score) <= 1
                return (
                  <button
                    key={m.score}
                    type="button"
                    onClick={() => handleQuickMoodSelect(m.score)}
                    title={`${m.label} (${m.score}/10)`}
                    className={`flex-1 py-1.5 rounded-xl text-center transition-all ${
                      active
                        ? 'bg-[#EC4899] text-white shadow-sm scale-105'
                        : 'bg-white/80 dark:bg-slate-800 hover:bg-pink-100 dark:hover:bg-pink-950/40'
                    }`}
                  >
                    <div className="text-base">{m.emoji}</div>
                    <div className="text-[10px] font-bold">{m.label}</div>
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Sleep Tracker (Lavender #F1EDFF / #8B5CF6) */}
        <Card className="rounded-3xl bg-gradient-to-br from-[#F1EDFF] to-white dark:from-purple-950/30 dark:to-slate-900 border-[#8B5CF6]/25 dark:border-purple-800/40">
          <CardContent className="pt-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#8B5CF6] dark:text-purple-300 flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5" /> Sleep Tracker
              </span>
              <span className="text-xs font-extrabold text-[#8B5CF6]">{trackers.sleepQuality}% quality</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {trackers.sleepHours}h
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setTrackers((p) => ({
                      ...p,
                      sleepHours: Math.max(0, Number((p.sleepHours - 0.5).toFixed(1))),
                    }))
                  }
                  className="p-1 rounded-lg bg-white dark:bg-slate-800 border border-purple-200 dark:border-purple-800 text-slate-600 dark:text-slate-300"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTrackers((p) => ({
                      ...p,
                      sleepHours: Math.min(14, Number((p.sleepHours + 0.5).toFixed(1))),
                    }))
                  }
                  className="p-1 rounded-lg bg-[#8B5CF6] text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <input
              type="range"
              min={30}
              max={100}
              value={trackers.sleepQuality}
              onChange={(e) => setTrackers((p) => ({ ...p, sleepQuality: Number(e.target.value) }))}
              className="w-full accent-[#8B5CF6]"
            />
          </CardContent>
        </Card>

        {/* Water Intake (Sky Blue #EFF6FF / #38BDF8) */}
        <Card className="rounded-3xl bg-gradient-to-br from-[#EFF6FF] to-white dark:from-sky-950/30 dark:to-slate-900 border-[#38BDF8]/30 dark:border-sky-800/40">
          <CardContent className="pt-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0284C7] dark:text-sky-300 flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[#38BDF8]" /> Water Intake
              </span>
              <span className="text-xs font-extrabold text-[#0284C7] dark:text-sky-300">{waterPercent}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {trackers.waterGlasses} / {trackers.waterTarget}
                <span className="text-xs font-semibold text-slate-500 ml-1">glasses</span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setTrackers((p) => ({ ...p, waterGlasses: Math.max(0, p.waterGlasses - 1) }))
                  }
                  className="p-1 rounded-lg bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 text-slate-600 dark:text-slate-300"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTrackers((p) => ({ ...p, waterGlasses: Math.min(20, p.waterGlasses + 1) }))
                  }
                  className="p-1 rounded-lg bg-[#38BDF8] text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="h-2 rounded-full bg-sky-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#3B82F6] transition-all duration-300"
                style={{ width: `${waterPercent}%` }}
              />
            </div>
          </CardContent>
        </Card>

        {/* Exercise Tracking (Soft Green #ECFDF5 / #10B981) */}
        <Card className="rounded-3xl bg-gradient-to-br from-[#ECFDF5] to-white dark:from-emerald-950/30 dark:to-slate-900 border-[#10B981]/25 dark:border-emerald-800/40">
          <CardContent className="pt-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#10B981] dark:text-emerald-300 flex items-center gap-1.5">
                <Dumbbell className="w-3.5 h-3.5" /> Exercise Log
              </span>
              <span className="text-xs font-extrabold text-[#10B981]">{totalExerciseMinutes} min today</span>
            </div>
            <form onSubmit={handleAddExercise} className="flex items-center gap-1.5">
              <input
                type="text"
                value={exerciseName}
                onChange={(e) => setExerciseName(e.target.value)}
                placeholder="Walk, Run, Yoga..."
                className="saas-input py-1.5 text-xs flex-1 min-w-0"
              />
              <input
                type="number"
                min={5}
                max={240}
                value={exerciseMins}
                onChange={(e) => setExerciseMins(e.target.value)}
                className="saas-input py-1.5 text-xs w-14 text-center"
              />
              <button
                type="submit"
                className="p-1.5 rounded-xl bg-[#10B981] text-white hover:opacity-90 shrink-0"
                title="Log exercise"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
            {(trackers.exerciseLogs || []).length > 0 && (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 truncate">
                Latest: {trackers.exerciseLogs[0].name} ({trackers.exerciseLogs[0].minutes}m)
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {loading ? (
        <LoadingSpinner label="Loading wellness workspace..." />
      ) : (
        <>
          {/* TAB 1: PERSONAL GOALS */}
          {activeTab === 'goals' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
                  {[
                    { id: 'all', label: 'All Goals' },
                    { id: 'short_term', label: 'Short-Term' },
                    { id: 'long_term', label: 'Long-Term' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTermFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        termFilter === f.id
                          ? 'bg-[#F1EDFF] dark:bg-purple-950/60 text-[#6C4CF1] dark:text-purple-300'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <Button
                  onClick={openCreateGoal}
                  className="bg-gradient-to-r from-[#10B981] to-[#14B8A6] hover:opacity-95"
                >
                  <Plus className="w-4 h-4" /> New Goal
                </Button>
              </div>

              {filteredGoals.length === 0 ? (
                <EmptyState
                  icon={Target}
                  title="No goals in this view"
                  description="Define short-term sprints or long-term life milestones with interactive progress tracking."
                  actionLabel="Create Goal"
                  onAction={openCreateGoal}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredGoals.map((goal) => {
                    const milestones = goal.milestones_json || goal.milestones || []
                    return (
                      <Card key={goal.id} className="rounded-3xl overflow-hidden">
                        <div className="h-1.5 bg-gradient-to-r from-[#10B981] via-[#38BDF8] to-[#8B5CF6]" />
                        <CardContent className="pt-5 space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Badge tone={goal.term === 'long_term' ? 'purple' : 'brand'}>
                                  {goal.term === 'long_term' ? 'Long-Term' : 'Short-Term'}
                                </Badge>
                                {goal.category && <Badge tone="neutral">{goal.category}</Badge>}
                                {goal.status === 'completed' && <Badge tone="success">Completed</Badge>}
                              </div>
                              <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-2">
                                {goal.title}
                              </h3>
                              {goal.description && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                  {goal.description}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditGoal(goal)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#6C4CF1] hover:bg-[#F1EDFF] dark:hover:bg-slate-800"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteGoal(goal)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#F43F5E] hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span className="text-slate-500">Progress</span>
                              <span className="text-[#10B981] dark:text-emerald-400">
                                {goal.progress_percent ?? 0}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={goal.progress_percent ?? 0}
                              onChange={(e) => handleProgressSlider(goal, e.target.value)}
                              className="w-full accent-[#10B981] cursor-pointer"
                            />
                          </div>

                          {Array.isArray(milestones) && milestones.length > 0 && (
                            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Milestones
                              </p>
                              {milestones.map((m, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => handleToggleMilestone(goal, idx)}
                                  className="w-full flex items-center gap-2 text-left text-xs py-1 hover:text-[#6C4CF1]"
                                >
                                  {m.completed ? (
                                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                                  ) : (
                                    <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                                  )}
                                  <span className={m.completed ? 'line-through text-slate-400' : ''}>
                                    {m.title}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DAILY REFLECTION JOURNAL */}
          {activeTab === 'journal' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-7 rounded-3xl overflow-hidden">
                <CardHeader className="bg-gradient-to-r from-[#FDF2F8] to-[#F1EDFF] dark:from-pink-950/25 dark:to-purple-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <CardTitle>Daily Reflection Entry</CardTitle>
                    <CardDescription>Track mood, energy, gratitude, wins, and lessons</CardDescription>
                  </div>
                  <input
                    type="date"
                    value={journalForm.journal_date}
                    onChange={(e) => e.target.value && handleSelectJournalDate(e.target.value)}
                    className="saas-input py-1.5 text-xs w-auto"
                  />
                </CardHeader>
                <CardContent className="pt-4">
                  <form onSubmit={handleSaveJournal} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded-2xl border border-pink-200/80 dark:border-pink-800/40 bg-[#FDF2F8]/60 dark:bg-pink-950/20 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="inline-flex items-center gap-1.5 text-[#EC4899]">
                            <Smile className="w-4 h-4" /> Mood Score
                          </span>
                          <Badge tone="purple">{journalForm.mood_score} / 10</Badge>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          value={journalForm.mood_score}
                          onChange={(e) => setJournalForm((f) => ({ ...f, mood_score: e.target.value }))}
                          className="w-full accent-[#EC4899]"
                        />
                      </div>

                      <div className="p-3.5 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/40 bg-[#ECFDF5]/60 dark:bg-emerald-950/20 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="inline-flex items-center gap-1.5 text-[#10B981]">
                            <BatteryCharging className="w-4 h-4" /> Energy Level
                          </span>
                          <Badge tone="success">{journalForm.energy_score} / 10</Badge>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          value={journalForm.energy_score}
                          onChange={(e) => setJournalForm((f) => ({ ...f, energy_score: e.target.value }))}
                          className="w-full accent-[#10B981]"
                        />
                      </div>
                    </div>

                    <Textarea
                      label="Gratitude"
                      value={journalForm.gratitude}
                      onChange={(e) => setJournalForm((f) => ({ ...f, gratitude: e.target.value }))}
                      rows={2}
                      placeholder="Three things you are grateful for today..."
                    />
                    <Textarea
                      label="Today's Wins"
                      value={journalForm.wins}
                      onChange={(e) => setJournalForm((f) => ({ ...f, wins: e.target.value }))}
                      rows={2}
                      placeholder="What went well today?"
                    />
                    <Textarea
                      label="Challenges & Lessons"
                      value={journalForm.challenges}
                      onChange={(e) => setJournalForm((f) => ({ ...f, challenges: e.target.value }))}
                      rows={2}
                      placeholder="What felt difficult and how can tomorrow be lighter?"
                    />
                    <Textarea
                      label="Open Reflection"
                      value={journalForm.reflection}
                      onChange={(e) => setJournalForm((f) => ({ ...f, reflection: e.target.value }))}
                      rows={3}
                      placeholder="Free-form thoughts..."
                    />

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        loading={savingJournal}
                        className="bg-gradient-to-r from-[#EC4899] to-[#8B5CF6]"
                      >
                        <Save className="w-4 h-4" /> Save Journal Entry
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-5 rounded-3xl overflow-hidden">
                <CardHeader className="bg-gradient-to-r from-[#EFF6FF] to-[#F1EDFF] dark:from-blue-950/25 dark:to-purple-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <CardTitle>Past Reflections</CardTitle>
                  <CardDescription>{journals.length} saved entries</CardDescription>
                </CardHeader>
                <CardContent className="pt-4">
                  {journals.length === 0 ? (
                    <EmptyState
                      icon={BookOpen}
                      title="No journal entries yet"
                      description="Save your first reflection on the left to build a mindfulness archive."
                    />
                  ) : (
                    <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                      {journals.map((j) => (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => handleSelectJournalDate(String(j.journal_date).slice(0, 10))}
                          className="w-full text-left p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-[#EC4899] transition-colors space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                              {String(j.journal_date).slice(0, 10)}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <Badge tone="purple">Mood {j.mood_score}/10</Badge>
                              <Badge tone="success">Energy {j.energy_score}/10</Badge>
                            </div>
                          </div>
                          {(j.wins || j.reflection || j.gratitude) && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                              {j.wins || j.reflection || j.gratitude}
                            </p>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* TAB 3: FOCUS & POMODORO TIMER */}
          {activeTab === 'focus' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-6 rounded-3xl overflow-hidden">
                <CardHeader className="bg-gradient-to-r from-[#EFF6FF] to-[#ECFDF5] dark:from-blue-950/25 dark:to-emerald-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <CardTitle>Focus & Pomodoro Timer</CardTitle>
                    <CardDescription>Link a task or habit and track distraction-free sessions</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5 pt-4">
                  <div className="grid grid-cols-3 gap-2.5">
                    {FOCUS_PRESETS.map((p) => {
                      const Icon = p.icon
                      const active = sessionType === p.key
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => selectPreset(p)}
                          className={`p-3 rounded-2xl border text-xs font-bold flex flex-col items-center gap-1 transition-all ${
                            active
                              ? 'border-transparent bg-gradient-to-br from-[#6C4CF1] to-[#3B82F6] text-white shadow-md'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{p.label}</span>
                          <span className="opacity-80">{p.minutes}m</span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Session Label"
                      value={focusTitle}
                      onChange={(e) => setFocusTitle(e.target.value)}
                      placeholder="What are you focusing on?"
                    />
                    <Input
                      label="Custom Minutes"
                      type="number"
                      min={1}
                      max={180}
                      value={durationMinutes}
                      onChange={(e) => handleCustomMinutes(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select
                      label="Link to Task (Optional)"
                      value={relatedTaskId}
                      onChange={(e) => setRelatedTaskId(e.target.value)}
                    >
                      <option value="">None</option>
                      {tasks
                        .filter((t) => t.status !== 'completed')
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                    </Select>
                    <Select
                      label="Link to Habit (Optional)"
                      value={relatedHabitId}
                      onChange={(e) => setRelatedHabitId(e.target.value)}
                    >
                      <option value="">None</option>
                      {habits.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="rounded-3xl bg-gradient-to-br from-[#F1EDFF]/80 via-white to-[#EFF6FF]/80 dark:from-slate-950 dark:to-purple-950/30 border border-purple-200/70 dark:border-slate-800 p-6 text-center space-y-3">
                    <Badge tone={running ? 'success' : 'purple'}>
                      {running ? 'Focus Active' : 'Ready'}
                    </Badge>
                    <div className="text-6xl font-extrabold font-mono tracking-tight text-slate-900 dark:text-white">
                      {minsDisplay}:{secsDisplay}
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#6C4CF1] via-[#3B82F6] to-[#10B981] transition-all duration-500"
                        style={{ width: `${focusProgress}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button onClick={toggleFocusRun} className="flex-1 bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6]">
                      {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {running ? 'Pause' : 'Start Timer'}
                    </Button>
                    <Button variant="secondary" onClick={resetFocus}>
                      <RotateCcw className="w-4 h-4" /> Reset
                    </Button>
                    <Button variant="success" onClick={() => logFocusSession('completed')}>
                      <CheckCircle2 className="w-4 h-4" /> Log Session
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-6 rounded-3xl overflow-hidden">
                <CardHeader className="bg-gradient-to-r from-[#F1EDFF] to-[#FDF2F8] dark:from-purple-950/25 dark:to-pink-950/20 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <CardTitle>Focus Session History</CardTitle>
                    <CardDescription>{focusSessions.length} logged session(s)</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="pt-4">
                  {focusSessions.length === 0 ? (
                    <EmptyState
                      icon={Timer}
                      title="No focus sessions logged yet"
                      description="Run a Pomodoro or Deep Work timer and click Log Session to track your focus hours."
                    />
                  ) : (
                    <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                      {focusSessions.map((s) => (
                        <div
                          key={s.id}
                          className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {s.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {(s.session_type || 'pomodoro').replace('_', ' ')} ·{' '}
                              {s.started_at ? new Date(s.started_at).toLocaleString() : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge tone="brand">{s.duration_minutes}m</Badge>
                            <Badge tone={s.status === 'completed' ? 'success' : 'warning'}>
                              {s.status}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}

      {/* Goal Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? 'Edit Personal Goal' : 'Create Personal Goal'}
        description="Break big ambitions into measurable milestones."
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <Input
            label="Goal Title"
            value={goalForm.title}
            onChange={(e) => setGoalForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="e.g., Complete Full-Stack Portfolio Project"
            required
          />
          <Textarea
            label="Description"
            value={goalForm.description}
            onChange={(e) => setGoalForm((f) => ({ ...f, description: e.target.value }))}
            rows={2}
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Time Horizon"
              value={goalForm.term}
              onChange={(e) => setGoalForm((f) => ({ ...f, term: e.target.value }))}
            >
              <option value="short_term">Short-Term</option>
              <option value="long_term">Long-Term</option>
            </Select>
            <Input
              label="Target Date"
              type="date"
              value={goalForm.target_date}
              onChange={(e) => setGoalForm((f) => ({ ...f, target_date: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold">
              <span>Initial Progress</span>
              <span>{goalForm.progress_percent}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={goalForm.progress_percent}
              onChange={(e) => setGoalForm((f) => ({ ...f, progress_percent: e.target.value }))}
              className="w-full accent-[#10B981]"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Milestones
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newMilestone}
                onChange={(e) => setNewMilestone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addMilestoneToForm()
                  }
                }}
                placeholder="Add a milestone step..."
                className="saas-input flex-1"
              />
              <Button type="button" variant="secondary" onClick={addMilestoneToForm}>
                Add
              </Button>
            </div>
            {goalForm.milestones_json.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {goalForm.milestones_json.map((m, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800"
                  >
                    <span>{m.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setGoalForm((f) => ({
                          ...f,
                          milestones_json: f.milestones_json.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-rose-500 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setGoalModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingGoal}>
              {editingGoal ? 'Save Changes' : 'Create Goal'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
