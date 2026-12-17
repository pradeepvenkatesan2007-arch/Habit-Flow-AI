import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  Clock,
  AlertTriangle,
  Trash2,
  Edit3,
  CheckCircle2,
  Circle,
  GripVertical,
  Repeat,
  Sun,
  Coffee,
  Palmtree,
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
import { schedulesApi, extractApiError } from '../lib/api'
import { useToast } from '../context/ToastContext'
import {
  toLocalDateString,
  parseDateString,
  addDays,
  formatTime12h,
  timeToMinutes,
  minutesToTime,
  computeDurationMinutes,
  getWeekDates,
  getMonthGridDates,
  extractArray,
  extractConflictsFromError,
  getCategoryStyle,
  getPriorityStyle,
} from '../lib/formatters'

const MODES = [
  { id: 'weekday', label: 'Weekday', icon: Sun },
  { id: 'weekend', label: 'Weekend', icon: Coffee },
  { id: 'vacation', label: 'Vacation', icon: Palmtree },
]

const CATEGORIES = [
  'Work',
  'Education and Learning',
  'Health and Fitness',
  'Mental Wellness',
  'Personal Development',
  'Daily Lifestyle',
  'Productivity',
  'Meal & Break',
  'General',
]

const COLORS = ['#6C4CF1', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#06B6D4', '#F97316']

const EMPTY_ACTIVITY_FORM = {
  title: '',
  description: '',
  category: 'Work',
  schedule_date: toLocalDateString(),
  start_time: '09:00',
  end_time: '10:00',
  duration_minutes: 60,
  priority: 'medium',
  is_recurring: false,
  recurrence_rule: 'daily',
  color: '#6C4CF1',
}

const DAILY_HOUR_SLOTS = Array.from({ length: 18 }, (_, i) => `${String(i + 5).padStart(2, '0')}:00`)

export function SchedulePage() {
  const { success, error: toastError, info } = useToast()

  const [viewMode, setViewMode] = useState('daily')
  const [selectedDate, setSelectedDate] = useState(() => toLocalDateString())
  const [scheduleMode, setScheduleMode] = useState('weekday')
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date()
    return d.getHours() * 60 + d.getMinutes()
  })

  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')

  const [schedulesByDate, setSchedulesByDate] = useState({})
  const [freeSlots, setFreeSlots] = useState([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editingActivity, setEditingActivity] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(EMPTY_ACTIVITY_FORM)

  const [conflictState, setConflictState] = useState({
    open: false,
    message: '',
    conflicts: [],
    pendingAction: null,
    availableSlots: [],
  })

  const [draggedActivity, setDraggedActivity] = useState(null)

  useEffect(() => {
    const id = setInterval(() => {
      const d = new Date()
      setNowMinutes(d.getHours() * 60 + d.getMinutes())
    }, 30000)
    return () => clearInterval(id)
  }, [])

  const rangeBounds = useMemo(() => {
    if (viewMode === 'daily') return { start: selectedDate, end: selectedDate }
    if (viewMode === 'weekly') {
      const week = getWeekDates(selectedDate)
      return { start: week[0], end: week[6] }
    }
    const grid = getMonthGridDates(selectedDate)
    return { start: grid[0].date, end: grid[grid.length - 1].date }
  }, [viewMode, selectedDate])

  const loadScheduleData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [rangeRes, freeRes] = await Promise.all([
        schedulesApi.getRange(rangeBounds.start, rangeBounds.end).catch(async () => {
          if (selectedDate === toLocalDateString()) {
            const today = await schedulesApi.getToday()
            return today ? [today] : []
          }
          return []
        }),
        schedulesApi.getFreeSlots(selectedDate, 30).catch(() => []),
      ])

      const list = extractArray(rangeRes, ['schedules', 'items'])
      const map = {}
      list.forEach((sched) => {
        const dKey = String(sched.schedule_date || selectedDate).slice(0, 10)
        map[dKey] = sched
      })

      if (selectedDate === toLocalDateString() && !map[selectedDate]) {
        try {
          const todaySched = await schedulesApi.getToday()
          if (todaySched) map[selectedDate] = todaySched
        } catch {
          // ignore
        }
      }

      setSchedulesByDate(map)
      if (map[selectedDate]?.mode) {
        setScheduleMode(map[selectedDate].mode)
      }
      const extractedFree = extractArray(freeRes, ['free_slots', 'slots', 'items'])
      if (extractedFree.length > 0 || !map[selectedDate]?.free_slots) {
        setFreeSlots(extractedFree)
      } else {
        setFreeSlots(map[selectedDate].free_slots)
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load schedule.'))
    } finally {
      setLoading(false)
    }
  }, [rangeBounds.start, rangeBounds.end, selectedDate])

  useEffect(() => {
    loadScheduleData()
  }, [loadScheduleData])

  const selectedSchedule = schedulesByDate[selectedDate]
  const dayActivities = useMemo(() => {
    const acts = selectedSchedule?.activities || []
    return [...acts].sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time))
  }, [selectedSchedule])

  const isTodaySelected = selectedDate === toLocalDateString()
  const nowTimeLabel = formatTime12h(minutesToTime(nowMinutes))

  // Index where current-time indicator sits in daily timeline
  const currentTimeInsertIndex = useMemo(() => {
    if (!isTodaySelected) return -1
    const idx = dayActivities.findIndex((a) => timeToMinutes(a.start_time) > nowMinutes)
    return idx === -1 ? dayActivities.length : idx
  }, [isTodaySelected, dayActivities, nowMinutes])

  const navigatePeriod = (dir) => {
    if (viewMode === 'daily') setSelectedDate((d) => addDays(d, dir))
    else if (viewMode === 'weekly') setSelectedDate((d) => addDays(d, dir * 7))
    else {
      const dt = parseDateString(selectedDate)
      dt.setMonth(dt.getMonth() + dir)
      setSelectedDate(toLocalDateString(dt))
    }
  }

  const handleGenerateSchedule = async (overrideMode = scheduleMode, force = true) => {
    setGenerating(true)
    try {
      await schedulesApi.generate({
        date: selectedDate,
        mode: overrideMode,
        force_regenerate: force,
      })
      success('Personalized AI schedule ready', `Generated ${overrideMode} schedule for ${selectedDate}.`)
      await loadScheduleData()
    } catch (err) {
      toastError('Failed to generate schedule', extractApiError(err))
    } finally {
      setGenerating(false)
    }
  }

  const openCreateModal = (prefill = {}) => {
    const start = prefill.start_time || '09:00'
    const duration = prefill.duration_minutes || 60
    const end = prefill.end_time || minutesToTime(timeToMinutes(start) + duration)
    setEditingActivity(null)
    setForm({
      ...EMPTY_ACTIVITY_FORM,
      schedule_date: prefill.schedule_date || selectedDate,
      start_time: start,
      end_time: end,
      duration_minutes: duration,
      title: prefill.title || '',
    })
    setModalOpen(true)
  }

  const openEditModal = (activity) => {
    setEditingActivity(activity)
    setForm({
      title: activity.title || '',
      description: activity.description || '',
      category: activity.category || 'General',
      schedule_date: selectedDate,
      start_time: activity.start_time || '09:00',
      end_time: activity.end_time || '10:00',
      duration_minutes:
        activity.duration_minutes || computeDurationMinutes(activity.start_time, activity.end_time),
      priority: activity.priority || 'medium',
      is_recurring: Boolean(activity.is_recurring),
      recurrence_rule: activity.recurrence_rule || 'daily',
      color: activity.color || getCategoryStyle(activity.category).hex,
    })
    setModalOpen(true)
  }

  const handleConflictError = async (err, pendingAction) => {
    const conflicts = extractConflictsFromError(err)
    const msg = extractApiError(err, 'This time slot overlaps with an existing activity.')
    let altSlots = freeSlots
    try {
      const targetDate = pendingAction.payload.schedule_date || selectedDate
      const res = await schedulesApi.getFreeSlots(targetDate, pendingAction.payload.duration_minutes || 30)
      altSlots = extractArray(res, ['free_slots', 'slots', 'items'])
    } catch {
      // keep existing freeSlots
    }
    setConflictState({
      open: true,
      message: msg,
      conflicts,
      pendingAction,
      availableSlots: altSlots,
    })
  }

  const handleSaveActivity = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) return
    setSaving(true)
    const duration = computeDurationMinutes(form.start_time, form.end_time)
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      category: form.category,
      schedule_date: form.schedule_date,
      date: form.schedule_date,
      start_time: form.start_time,
      end_time: form.end_time,
      duration_minutes: duration,
      priority: form.priority,
      is_recurring: form.is_recurring,
      recurrence_rule: form.is_recurring ? form.recurrence_rule : null,
      color: form.color,
    }

    try {
      if (editingActivity) {
        await schedulesApi.updateActivity(editingActivity.id, payload)
        success('Activity updated', payload.title)
      } else {
        await schedulesApi.createActivity(payload)
        success('Activity added', payload.title)
      }
      setModalOpen(false)
      await loadScheduleData()
    } catch (err) {
      if (err.response?.status === 409) {
        setModalOpen(false)
        await handleConflictError(err, {
          type: editingActivity ? 'update' : 'create',
          activityId: editingActivity?.id,
          payload,
        })
      } else {
        toastError('Save failed', extractApiError(err))
      }
    } finally {
      setSaving(false)
    }
  }

  const resolveConflictWithOverlap = async () => {
    const { pendingAction } = conflictState
    if (!pendingAction) return
    const payload = { ...pendingAction.payload, allow_overlap: true }
    try {
      if (pendingAction.type === 'update') {
        await schedulesApi.updateActivity(pendingAction.activityId, payload)
      } else {
        await schedulesApi.createActivity(payload)
      }
      setConflictState((s) => ({ ...s, open: false }))
      success('Saved with overlap', payload.title)
      await loadScheduleData()
    } catch (err) {
      toastError('Could not save', extractApiError(err))
    }
  }

  const resolveConflictWithSlot = async (slot) => {
    const { pendingAction } = conflictState
    if (!pendingAction) return
    const dur = pendingAction.payload.duration_minutes || 30
    const newStart = slot.start_time
    const slotEndMin = timeToMinutes(slot.end_time)
    const desiredEndMin = Math.min(slotEndMin, timeToMinutes(newStart) + dur)
    const newEnd = minutesToTime(desiredEndMin)
    const payload = {
      ...pendingAction.payload,
      start_time: newStart,
      end_time: newEnd,
      duration_minutes: computeDurationMinutes(newStart, newEnd),
    }
    try {
      if (pendingAction.type === 'update') {
        await schedulesApi.updateActivity(pendingAction.activityId, payload)
      } else {
        await schedulesApi.createActivity(payload)
      }
      setConflictState((s) => ({ ...s, open: false }))
      success('Moved to free slot', `${payload.title} scheduled at ${formatTime12h(newStart)}.`)
      await loadScheduleData()
    } catch (err) {
      toastError('Could not apply slot', extractApiError(err))
    }
  }

  const handleDeleteActivity = async (activity) => {
    try {
      await schedulesApi.deleteActivity(activity.id)
      success('Activity removed', activity.title)
      setModalOpen(false)
      await loadScheduleData()
    } catch (err) {
      toastError('Delete failed', extractApiError(err))
    }
  }

  const handleToggleStatus = async (activity) => {
    const nextStatus = activity.status === 'completed' ? 'pending' : 'completed'
    try {
      await schedulesApi.updateActivity(activity.id, { status: nextStatus })
      await loadScheduleData()
    } catch (err) {
      toastError('Status update failed', extractApiError(err))
    }
  }

  const handleDropOnTimeSlot = async (targetTime, targetDate = selectedDate) => {
    if (!draggedActivity) return
    const dur =
      draggedActivity.duration_minutes ||
      computeDurationMinutes(draggedActivity.start_time, draggedActivity.end_time)
    const newEnd = minutesToTime(timeToMinutes(targetTime) + dur)
    const payload = {
      title: draggedActivity.title,
      schedule_date: targetDate,
      date: targetDate,
      start_time: targetTime,
      end_time: newEnd,
      duration_minutes: dur,
    }
    setDraggedActivity(null)
    try {
      await schedulesApi.updateActivity(draggedActivity.id, payload)
      success('Rescheduled', `${payload.title} → ${targetDate} at ${formatTime12h(targetTime)}`)
      await loadScheduleData()
    } catch (err) {
      if (err.response?.status === 409) {
        await handleConflictError(err, {
          type: 'update',
          activityId: draggedActivity.id,
          payload,
        })
      } else {
        toastError('Could not reschedule', extractApiError(err))
      }
    }
  }

  const handleDropOnDate = async (targetDate) => {
    if (!draggedActivity) return
    const dur =
      draggedActivity.duration_minutes ||
      computeDurationMinutes(draggedActivity.start_time, draggedActivity.end_time)
    const payload = {
      title: draggedActivity.title,
      schedule_date: targetDate,
      date: targetDate,
      start_time: draggedActivity.start_time,
      end_time: draggedActivity.end_time,
      duration_minutes: dur,
    }
    setDraggedActivity(null)
    try {
      await schedulesApi.updateActivity(draggedActivity.id, payload)
      success('Moved to new day', `${payload.title} → ${targetDate}`)
      await loadScheduleData()
    } catch (err) {
      if (err.response?.status === 409) {
        await handleConflictError(err, {
          type: 'update',
          activityId: draggedActivity.id,
          payload,
        })
      } else {
        toastError('Move failed', extractApiError(err))
      }
    }
  }

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate])
  const monthGrid = useMemo(() => getMonthGridDates(selectedDate), [selectedDate])

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#3B82F6] to-[#6C4CF1] text-white flex items-center justify-center shadow-lg shadow-[#3B82F6]/25">
            <CalendarDays className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Smart Schedule & Calendar
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Color-coded timeblocks, drag-and-drop rescheduling, and conflict-safe AI planning.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Mode Switcher */}
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-sm">
            {['daily', 'weekly', 'monthly'].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setViewMode(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                  viewMode === v
                    ? 'bg-gradient-to-r from-[#3B82F6] to-[#6C4CF1] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          {/* Schedule Mode Switcher */}
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-sm">
            {MODES.map((m) => {
              const Icon = m.icon
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setScheduleMode(m.id)
                    info(`Mode set to ${m.label}`, 'Click AI Regenerate to rebuild the day in this mode.')
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    scheduleMode === m.id
                      ? 'bg-[#EFF6FF] dark:bg-blue-950/60 text-[#3B82F6] dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {m.label}
                </button>
              )
            })}
          </div>

          <Button
            variant="secondary"
            onClick={() => handleGenerateSchedule(scheduleMode, true)}
            loading={generating}
            className="border-[#6C4CF1]/30 hover:border-[#6C4CF1]"
          >
            <Sparkles className="w-4 h-4 text-[#6C4CF1]" />
            AI Regenerate
          </Button>
          <Button
            onClick={() => openCreateModal()}
            className="bg-gradient-to-r from-[#3B82F6] to-[#6C4CF1] hover:opacity-95"
          >
            <Plus className="w-4 h-4" />
            Add Activity
          </Button>
        </div>
      </div>

      {/* Vibrant Calendar Navigation Bar */}
      <Card className="rounded-2xl bg-gradient-to-r from-[#EFF6FF]/70 via-white to-[#F1EDFF]/70 dark:from-slate-900 dark:to-slate-900">
        <CardContent className="py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigatePeriod(-1)}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedDate(toLocalDateString())}
              className="text-[#3B82F6] dark:text-blue-300 font-bold"
            >
              Today
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigatePeriod(1)}>
              <ChevronRight className="w-4 h-4" />
            </Button>
            <span className="ml-2 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              {parseDateString(selectedDate).toLocaleDateString(undefined, {
                weekday: viewMode === 'daily' ? 'long' : undefined,
                month: 'long',
                day: viewMode !== 'monthly' ? 'numeric' : undefined,
                year: 'numeric',
              })}
            </span>
          </div>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="saas-input py-1.5 text-xs w-auto"
          />
        </CardContent>
      </Card>

      {error && <ErrorBanner message={error} onRetry={loadScheduleData} />}

      {loading ? (
        <LoadingSpinner label="Loading schedule..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Calendar Area */}
          <div className="lg:col-span-8 xl:col-span-9">
            {viewMode === 'daily' && (
              <Card className="rounded-3xl">
                <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <CardTitle>Daily Timeline</CardTitle>
                    <CardDescription>
                      {dayActivities.length} scheduled block{dayActivities.length === 1 ? '' : 's'} · Drag any card onto an hour slot to reschedule
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {isTodaySelected && (
                      <Badge tone="danger">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
                        Now: {nowTimeLabel}
                      </Badge>
                    )}
                    {selectedSchedule?.generated_by && (
                      <Badge tone="purple">
                        {selectedSchedule.generated_by === 'ai' ? 'AI Generated' : 'Custom'}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="pt-4">
                  {dayActivities.length === 0 ? (
                    <EmptyState
                      icon={CalendarDays}
                      title="No activities planned for this day"
                      description="Let HabitFlow AI craft a balanced schedule or add your first timeblock manually."
                      actionLabel="Generate AI Schedule"
                      onAction={() => handleGenerateSchedule(scheduleMode, true)}
                    />
                  ) : (
                    <div className="space-y-4">
                      <div className="space-y-2.5">
                        {dayActivities.map((act, idx) => {
                          const done = act.status === 'completed'
                          const catStyle = getCategoryStyle(act.category)
                          const pStyle = getPriorityStyle(act.priority)
                          const blockColor = act.color || catStyle.hex
                          const showNowBefore = isTodaySelected && idx === currentTimeInsertIndex
                          const isCurrentBlock =
                            isTodaySelected &&
                            nowMinutes >= timeToMinutes(act.start_time) &&
                            nowMinutes < timeToMinutes(act.end_time)

                          return (
                            <React.Fragment key={act.id}>
                              {showNowBefore && (
                                <div className="flex items-center gap-2 py-1">
                                  <span className="w-2.5 h-2.5 rounded-full bg-[#F43F5E] shadow-sm shadow-rose-500/50" />
                                  <div className="flex-1 h-0.5 bg-gradient-to-r from-[#F43F5E] to-[#EC4899]" />
                                  <span className="text-[11px] font-extrabold text-[#F43F5E] px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40">
                                    Current Time · {nowTimeLabel}
                                  </span>
                                </div>
                              )}

                              <div
                                draggable
                                onDragStart={() => setDraggedActivity(act)}
                                onDragEnd={() => setDraggedActivity(null)}
                                className={`group flex items-center gap-3 p-3.5 rounded-2xl border transition-all cursor-grab active:cursor-grabbing ${
                                  done
                                    ? 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200/60 dark:border-slate-800/60 opacity-75'
                                    : isCurrentBlock
                                    ? 'bg-gradient-to-r from-[#EFF6FF] to-[#F1EDFF] dark:from-blue-950/40 dark:to-purple-950/30 border-[#3B82F6] shadow-md shadow-[#3B82F6]/15'
                                    : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-[#3B82F6]/60 hover:shadow-md'
                                }`}
                              >
                                <GripVertical className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(act)}
                                  className="shrink-0 text-slate-400 hover:text-[#10B981]"
                                  title="Toggle completed"
                                >
                                  {done ? (
                                    <CheckCircle2 className="w-5 h-5 text-[#10B981]" />
                                  ) : (
                                    <Circle className="w-5 h-5" />
                                  )}
                                </button>
                                <div
                                  className="w-1.5 h-11 rounded-full shrink-0"
                                  style={{ backgroundColor: blockColor }}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span
                                      className={`text-sm font-bold ${
                                        done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                                      }`}
                                    >
                                      {act.title}
                                    </span>
                                    {act.category && (
                                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${catStyle.pill}`}>
                                        {act.category}
                                      </span>
                                    )}
                                    {isCurrentBlock && <Badge tone="brand">Active Now</Badge>}
                                    {act.is_recurring && (
                                      <Badge tone="purple">
                                        <Repeat className="w-3 h-3" /> {act.recurrence_rule || 'recurring'}
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    <span className="inline-flex items-center gap-1 font-semibold text-[#3B82F6] dark:text-blue-400">
                                      <Clock className="w-3.5 h-3.5" />
                                      {formatTime12h(act.start_time)} – {formatTime12h(act.end_time)}
                                    </span>
                                    {act.description && <span className="truncate">{act.description}</span>}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${pStyle.pill}`}>
                                    {pStyle.label}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(act)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#3B82F6] hover:bg-blue-50 dark:hover:bg-slate-800"
                                    title="Edit activity"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteActivity(act)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#F43F5E] hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                    title="Delete activity"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </React.Fragment>
                          )
                        })}

                        {isTodaySelected && currentTimeInsertIndex === dayActivities.length && (
                          <div className="flex items-center gap-2 py-1">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#F43F5E]" />
                            <div className="flex-1 h-0.5 bg-gradient-to-r from-[#F43F5E] to-[#EC4899]" />
                            <span className="text-[11px] font-extrabold text-[#F43F5E] px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40">
                              Current Time · {nowTimeLabel}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Drop-target Hourly Slots */}
                      <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                          Quick Drop & Click-to-Schedule Hour Grid
                        </p>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                          {DAILY_HOUR_SLOTS.map((slot) => (
                            <div
                              key={slot}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={() => handleDropOnTimeSlot(slot, selectedDate)}
                              onClick={() => openCreateModal({ start_time: slot, duration_minutes: 60 })}
                              className={`rounded-xl border border-dashed p-2 text-center text-xs font-semibold cursor-pointer transition-all ${
                                draggedActivity
                                  ? 'border-[#3B82F6] bg-[#EFF6FF] dark:bg-blue-950/40 text-[#3B82F6] dark:text-blue-300'
                                  : 'border-slate-200 dark:border-slate-800 hover:border-[#6C4CF1] hover:bg-[#F1EDFF]/50 dark:hover:bg-slate-800/60 text-slate-500'
                              }`}
                            >
                              {formatTime12h(slot)}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {viewMode === 'weekly' && (
              <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                {weekDates.map((dateStr) => {
                  const sched = schedulesByDate[dateStr]
                  const acts = [...(sched?.activities || [])].sort(
                    (a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time)
                  )
                  const isSelected = dateStr === selectedDate
                  const isToday = dateStr === toLocalDateString()
                  const dt = parseDateString(dateStr)
                  return (
                    <div
                      key={dateStr}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOnDate(dateStr)}
                      onClick={() => setSelectedDate(dateStr)}
                      className={`saas-card rounded-2xl p-3 flex flex-col min-h-[270px] cursor-pointer transition-all ${
                        isSelected
                          ? 'ring-2 ring-[#6C4CF1] border-[#6C4CF1] shadow-md shadow-[#6C4CF1]/15'
                          : isToday
                          ? 'border-[#3B82F6]/60 bg-[#EFF6FF]/30 dark:bg-blue-950/15'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <div className="text-[11px] font-bold uppercase text-slate-400">
                            {dt.toLocaleDateString(undefined, { weekday: 'short' })}
                          </div>
                          <div
                            className={`text-sm font-extrabold ${
                              isToday ? 'text-[#3B82F6] dark:text-blue-400' : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {dt.getDate()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedDate(dateStr)
                            openCreateModal({ schedule_date: dateStr })
                          }}
                          className="p-1 rounded-lg hover:bg-[#F1EDFF] dark:hover:bg-slate-800 text-slate-400 hover:text-[#6C4CF1]"
                          title="Add to day"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="space-y-1.5 flex-1">
                        {acts.length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic py-4 text-center">No events</p>
                        ) : (
                          acts.map((act) => {
                            const catHex = act.color || getCategoryStyle(act.category).hex
                            return (
                              <div
                                key={act.id}
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation()
                                  setDraggedActivity(act)
                                }}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setSelectedDate(dateStr)
                                  openEditModal(act)
                                }}
                                className="p-2 rounded-xl text-xs border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:shadow-sm transition-all"
                                style={{ borderLeftWidth: '4px', borderLeftColor: catHex }}
                              >
                                <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {act.title}
                                </p>
                                <p className="text-[10px] font-medium text-slate-500 mt-0.5">
                                  {formatTime12h(act.start_time)}
                                </p>
                              </div>
                            )
                          })
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {viewMode === 'monthly' && (
              <Card className="rounded-3xl">
                <CardContent className="pt-5">
                  <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-slate-400 pb-2">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                      <div key={d}>{d}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {monthGrid.map((cell) => {
                      const acts = schedulesByDate[cell.date]?.activities || []
                      const isSelected = cell.date === selectedDate
                      const isToday = cell.date === toLocalDateString()
                      return (
                        <div
                          key={cell.date}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropOnDate(cell.date)}
                          onClick={() => setSelectedDate(cell.date)}
                          className={`min-h-[88px] rounded-xl border p-1.5 cursor-pointer transition-all ${
                            isSelected
                              ? 'border-[#6C4CF1] bg-[#F1EDFF]/70 dark:bg-purple-950/30 ring-1 ring-[#6C4CF1]'
                              : isToday
                              ? 'border-[#3B82F6] bg-[#EFF6FF]/60 dark:bg-blue-950/20'
                              : cell.inCurrentMonth
                              ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#3B82F6]/60'
                              : 'border-slate-100 dark:border-slate-800/40 bg-slate-50/50 dark:bg-slate-950/30 opacity-50'
                          }`}
                        >
                          <div className="flex items-center justify-between px-1">
                            <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                              {cell.dayNumber}
                            </span>
                            {acts.length > 0 && (
                              <span className="text-[10px] font-bold px-1.5 rounded-full bg-gradient-to-r from-[#3B82F6] to-[#6C4CF1] text-white">
                                {acts.length}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 space-y-1">
                            {acts.slice(0, 2).map((act) => (
                              <div
                                key={act.id}
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation()
                                  setDraggedActivity(act)
                                }}
                                className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 truncate border-l-2"
                                style={{ borderLeftColor: act.color || getCategoryStyle(act.category).hex }}
                              >
                                {act.title}
                              </div>
                            ))}
                            {acts.length > 2 && (
                              <div className="text-[10px] text-[#6C4CF1] font-semibold px-1">
                                +{acts.length - 2} more
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Free-time Slots Sidebar */}
          <div className="lg:col-span-4 xl:col-span-3 space-y-4">
            <Card className="rounded-3xl overflow-hidden border-[#10B981]/25 dark:border-emerald-800/40">
              <CardHeader className="bg-gradient-to-r from-[#ECFDF5] to-cyan-50 dark:from-emerald-950/30 dark:to-cyan-950/20 border-b border-emerald-100/70 dark:border-slate-800 pb-4">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Clock className="w-4 h-4 text-[#10B981]" />
                    Open Free Slots
                  </CardTitle>
                  <CardDescription className="text-xs">Available windows on {selectedDate}</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                {freeSlots.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No open gaps detected (or schedule not generated yet).
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {freeSlots.map((slot, i) => (
                      <div
                        key={`${slot.start_time}-${i}`}
                        className="p-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/50 bg-[#ECFDF5]/70 dark:bg-emerald-950/20 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                            {formatTime12h(slot.start_time)} – {formatTime12h(slot.end_time)}
                          </p>
                          <p className="text-[11px] font-semibold text-[#10B981] dark:text-emerald-400">
                            {slot.duration_minutes || computeDurationMinutes(slot.start_time, slot.end_time)} min free
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            openCreateModal({
                              schedule_date: selectedDate,
                              start_time: slot.start_time,
                              end_time: slot.end_time,
                              duration_minutes:
                                slot.duration_minutes ||
                                computeDurationMinutes(slot.start_time, slot.end_time),
                            })
                          }
                        >
                          <Plus className="w-3.5 h-3.5" /> Book
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {selectedSchedule?.summary && (
              <Card className="rounded-3xl bg-gradient-to-br from-[#F1EDFF]/70 to-white dark:from-purple-950/20 dark:to-slate-900">
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#6C4CF1]" /> AI Day Summary
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {selectedSchedule.summary}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Activity Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingActivity ? 'Edit Activity' : 'Schedule New Activity'}
        description="Conflict detection automatically guards against accidental double-booking."
      >
        <form onSubmit={handleSaveActivity} className="space-y-4">
          <Input
            label="Activity Title"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="e.g., Deep Study Block"
            required
          />
          <Textarea
            label="Notes / Description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            rows={2}
            placeholder="Optional context or focus goal..."
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Date"
              type="date"
              value={form.schedule_date}
              onChange={(e) => setForm((f) => ({ ...f, schedule_date: e.target.value }))}
              required
            />
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => {
                const cat = e.target.value
                setForm((f) => ({ ...f, category: cat, color: getCategoryStyle(cat).hex }))
              }}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Start Time"
              type="time"
              value={form.start_time}
              onChange={(e) => {
                const start_time = e.target.value
                const end_time = minutesToTime(timeToMinutes(start_time) + (Number(form.duration_minutes) || 30))
                setForm((f) => ({ ...f, start_time, end_time }))
              }}
              required
            />
            <Input
              label="End Time"
              type="time"
              value={form.end_time}
              onChange={(e) => {
                const end_time = e.target.value
                setForm((f) => ({
                  ...f,
                  end_time,
                  duration_minutes: computeDurationMinutes(f.start_time, end_time),
                }))
              }}
              required
            />
            <Input
              label="Duration (m)"
              type="number"
              min={5}
              max={720}
              value={form.duration_minutes}
              onChange={(e) => {
                const mins = Math.max(5, Number(e.target.value) || 30)
                setForm((f) => ({
                  ...f,
                  duration_minutes: mins,
                  end_time: minutesToTime(timeToMinutes(f.start_time) + mins),
                }))
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Color Tag
              </label>
              <div className="flex items-center gap-2 pt-1.5">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, color: c }))}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      form.color === c ? 'scale-125 ring-2 ring-offset-2 ring-[#6C4CF1]' : ''
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-3">
            <Toggle
              checked={form.is_recurring}
              onChange={(val) => setForm((f) => ({ ...f, is_recurring: val }))}
              label="Recurring Activity"
              description="Repeat automatically on your schedule"
            />
            {form.is_recurring && (
              <Select
                label="Recurrence Pattern"
                value={form.recurrence_rule}
                onChange={(e) => setForm((f) => ({ ...f, recurrence_rule: e.target.value }))}
              >
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays (Mon–Fri)</option>
                <option value="weekly">Weekly</option>
              </Select>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {editingActivity ? (
              <Button
                type="button"
                variant="danger"
                onClick={() => handleDeleteActivity(editingActivity)}
              >
                <Trash2 className="w-4 h-4" /> Delete
              </Button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editingActivity ? 'Save Changes' : 'Add Activity'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Conflict Detection Modal (409 Conflict) */}
      <Modal
        open={conflictState.open}
        onClose={() => setConflictState((s) => ({ ...s, open: false }))}
        title="Schedule Conflict Detected"
        description="HabitFlow never overwrites your existing events silently. Choose how to resolve this overlap."
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3.5 text-sm text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <p className="font-semibold">{conflictState.message}</p>
              {conflictState.conflicts.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs">
                  {conflictState.conflicts.map((c, idx) => (
                    <li key={c.id || idx}>
                      • <strong>{c.title}</strong> ({formatTime12h(c.start_time)} – {formatTime12h(c.end_time)})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {conflictState.availableSlots.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Move to an Open Free Slot
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto">
                {conflictState.availableSlots.map((slot, i) => (
                  <button
                    key={`${slot.start_time}-${i}`}
                    type="button"
                    onClick={() => resolveConflictWithSlot(slot)}
                    className="p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-[#ECFDF5] dark:bg-emerald-950/30 hover:bg-emerald-100/80 text-left transition-colors"
                  >
                    <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                      {formatTime12h(slot.start_time)} – {formatTime12h(slot.end_time)}
                    </div>
                    <div className="text-[11px] text-[#10B981] dark:text-emerald-400">
                      Click to schedule here
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              variant="secondary"
              onClick={() => setConflictState((s) => ({ ...s, open: false }))}
            >
              Cancel
            </Button>
            <Button variant="danger" onClick={resolveConflictWithOverlap}>
              Overlap Anyway
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
