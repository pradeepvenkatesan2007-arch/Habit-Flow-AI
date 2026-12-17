import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  CheckSquare,
  Plus,
  CheckCircle2,
  Circle,
  CalendarClock,
  Sparkles,
  Edit3,
  Trash2,
  Clock,
  ArrowRight,
  Search,
  Tag,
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
  Modal,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from '../components/ui'
import { tasksApi, extractApiError } from '../lib/api'
import { useToast } from '../context/ToastContext'
import {
  toLocalDateString,
  formatTime12h,
  timeToMinutes,
  minutesToTime,
  computeDurationMinutes,
  extractArray,
  getCategoryStyle,
  getPriorityStyle,
  getTaskStatusStyle,
} from '../lib/formatters'

const TASK_CATEGORIES = [
  'Work',
  'Study',
  'Health',
  'Personal Development',
  'Financial',
  'Productivity',
  'General',
]

const EMPTY_TASK_FORM = {
  title: '',
  description: '',
  category: 'Work',
  priority: 'medium',
  deadline: '',
  scheduled_date: toLocalDateString(),
  start_time: '',
  end_time: '',
  estimated_minutes: 45,
}

export function TasksPage() {
  const { success, error: toastError } = useToast()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tasks, setTasks] = useState([])
  const [suggestions, setSuggestions] = useState([])
  const [applyingId, setApplyingId] = useState(null)

  const [tab, setTab] = useState('pending')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(EMPTY_TASK_FORM)

  const loadTasks = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [tasksRes, sugRes] = await Promise.all([
        tasksApi.list(),
        tasksApi.getRescheduleSuggestions().catch(() => []),
      ])
      setTasks(extractArray(tasksRes, ['tasks', 'items']))
      setSuggestions(extractArray(sugRes, ['suggestions', 'items']))
    } catch (err) {
      setError(extractApiError(err, 'Unable to load tasks.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadTasks()
  }, [loadTasks])

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const isCompleted = t.status === 'completed'
      if (tab === 'pending' && isCompleted) return false
      if (tab === 'completed' && !isCompleted) return false
      if (priorityFilter !== 'all' && (t.priority || '').toLowerCase() !== priorityFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchTitle = (t.title || '').toLowerCase().includes(q)
        const matchDesc = (t.description || '').toLowerCase().includes(q)
        if (!matchTitle && !matchDesc) return false
      }
      return true
    })
  }, [tasks, tab, priorityFilter, search])

  const openCreateModal = () => {
    setEditingTask(null)
    setForm(EMPTY_TASK_FORM)
    setModalOpen(true)
  }

  const openEditModal = (task) => {
    setEditingTask(task)
    setForm({
      title: task.title || '',
      description: task.description || '',
      category: task.category || 'General',
      priority: task.priority || 'medium',
      deadline: task.deadline ? String(task.deadline).slice(0, 16) : '',
      scheduled_date: task.scheduled_date ? String(task.scheduled_date).slice(0, 10) : '',
      start_time: task.start_time || '',
      end_time: task.end_time || '',
      estimated_minutes: task.estimated_minutes || 30,
    })
    setModalOpen(true)
  }

  const handleSaveTask = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) return
    setSaving(true)

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      category: form.category,
      priority: form.priority,
      deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
      scheduled_date: form.scheduled_date || null,
      start_time: form.start_time || null,
      end_time:
        form.end_time ||
        (form.start_time
          ? minutesToTime(timeToMinutes(form.start_time) + (Number(form.estimated_minutes) || 30))
          : null),
      estimated_minutes: Number(form.estimated_minutes) || 30,
    }

    try {
      if (editingTask) {
        await tasksApi.update(editingTask.id, payload)
        success('Task updated', payload.title)
      } else {
        await tasksApi.create(payload)
        success('Task created', payload.title)
      }
      setModalOpen(false)
      await loadTasks()
    } catch (err) {
      toastError('Failed to save task', extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleCompleteTask = async (task) => {
    try {
      await tasksApi.complete(task.id)
      success('Task completed', `${task.title} (+15 XP)`)
      await loadTasks()
    } catch (err) {
      toastError('Could not complete task', extractApiError(err))
    }
  }

  const handleDeleteTask = async (task) => {
    try {
      await tasksApi.delete(task.id)
      success('Task deleted', task.title)
      await loadTasks()
    } catch (err) {
      toastError('Could not delete task', extractApiError(err))
    }
  }

  const handleApplyReschedule = async (sug) => {
    const taskId = sug.task?.id || sug.task_id || sug.id
    const date = sug.suggested_date || toLocalDateString()
    const startTime = sug.start_time
    const endTime =
      sug.end_time ||
      minutesToTime(timeToMinutes(startTime) + (sug.duration_minutes || sug.task?.estimated_minutes || 30))

    setApplyingId(taskId)
    try {
      await tasksApi.applyReschedule(taskId, {
        date,
        scheduled_date: date,
        start_time: startTime,
        end_time: endTime,
      })
      success('Task rescheduled', `${sug.task?.title || 'Task'} placed at ${formatTime12h(startTime)}`)
      await loadTasks()
    } catch (err) {
      toastError('Reschedule conflict', extractApiError(err))
    } finally {
      setApplyingId(null)
    }
  }

  const pendingCount = tasks.filter((t) => t.status !== 'completed').length
  const completedCount = tasks.filter((t) => t.status === 'completed').length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#10B981] to-[#14B8A6] text-white flex items-center justify-center shadow-lg shadow-[#10B981]/25">
            <CheckSquare className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Smart Tasks & Rescheduler
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Color-coded priorities and automatic pairing of overdue tasks with open calendar slots.
            </p>
          </div>
        </div>
        <Button
          onClick={openCreateModal}
          className="bg-gradient-to-r from-[#10B981] to-[#06B6D4] hover:opacity-95"
        >
          <Plus className="w-4 h-4" />
          Add Task
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadTasks} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Task List */}
        <div className="lg:col-span-8 space-y-4">
          <Card className="rounded-3xl overflow-hidden">
            <CardContent className="pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 p-1 bg-slate-50 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setTab('pending')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      tab === 'pending'
                        ? 'bg-gradient-to-r from-[#10B981] to-[#14B8A6] text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Pending ({pendingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('completed')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      tab === 'completed'
                        ? 'bg-gradient-to-r from-[#10B981] to-[#14B8A6] text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Completed ({completedCount})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search tasks..."
                      className="saas-input pl-8 py-1.5 text-xs w-44"
                    />
                  </div>
                  <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    className="saas-input py-1.5 text-xs w-auto"
                  >
                    <option value="all">All Priorities</option>
                    <option value="high">High Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="low">Low Priority</option>
                  </select>
                </div>
              </div>

              {loading ? (
                <LoadingSpinner label="Loading tasks..." />
              ) : filteredTasks.length === 0 ? (
                <EmptyState
                  icon={CheckSquare}
                  title={tab === 'pending' ? 'No pending tasks' : 'No completed tasks yet'}
                  description={
                    tab === 'pending'
                      ? 'Add a task with a deadline and time slot to keep your week organized.'
                      : 'Completed tasks will appear here along with earned XP.'
                  }
                  actionLabel={tab === 'pending' ? 'Add Task' : undefined}
                  onAction={tab === 'pending' ? openCreateModal : undefined}
                />
              ) : (
                <div className="space-y-2.5">
                  {filteredTasks.map((task) => {
                    const done = task.status === 'completed'
                    const pStyle = getPriorityStyle(task.priority)
                    const sStyle = getTaskStatusStyle(task)
                    const catStyle = getCategoryStyle(task.category)
                    return (
                      <motion.div
                        key={task.id}
                        whileHover={{ x: 2 }}
                        className={`flex items-start justify-between gap-3 p-4 rounded-2xl border transition-all ${
                          done
                            ? 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200/60 dark:border-slate-800/60 opacity-75'
                            : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:shadow-md'
                        }`}
                        style={{ borderLeftWidth: '4px', borderLeftColor: done ? '#10B981' : pStyle.hex }}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <motion.button
                            whileTap={{ scale: 0.85 }}
                            type="button"
                            disabled={done}
                            onClick={() => handleCompleteTask(task)}
                            className="mt-0.5 text-slate-400 hover:text-[#10B981] disabled:pointer-events-none shrink-0"
                            title={done ? 'Completed' : 'Mark completed'}
                          >
                            {done ? (
                              <CheckCircle2 className="w-5 h-5 text-[#10B981]" />
                            ) : (
                              <Circle className="w-5 h-5" />
                            )}
                          </motion.button>

                          <div className="min-w-0 space-y-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-sm font-extrabold ${
                                  done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {task.title}
                              </span>
                              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 ${pStyle.pill}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${pStyle.dot}`} />
                                {pStyle.label}
                              </span>
                              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${sStyle.pill}`}>
                                {sStyle.label}
                              </span>
                              {task.category && (
                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${catStyle.pill}`}>
                                  <Tag className="w-3 h-3" /> {task.category}
                                </span>
                              )}
                            </div>
                            {task.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                                {task.description}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                              {task.scheduled_date && (
                                <span className="inline-flex items-center gap-1 font-medium text-[#3B82F6] dark:text-blue-400">
                                  <CalendarClock className="w-3.5 h-3.5" />
                                  {String(task.scheduled_date).slice(0, 10)}
                                  {task.start_time ? ` · ${formatTime12h(task.start_time)}` : ''}
                                </span>
                              )}
                              {task.estimated_minutes && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {task.estimated_minutes}m
                                </span>
                              )}
                              {task.deadline && (
                                <span className="text-[#F97316] dark:text-orange-400 font-semibold">
                                  Due {new Date(task.deadline).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(task)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#3B82F6] hover:bg-blue-50 dark:hover:bg-slate-800"
                            title="Edit task"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(task)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#F43F5E] hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="Delete task"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </motion.div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Smart Unfinished-Task Rescheduling Panel */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="rounded-3xl overflow-hidden border-[#6C4CF1]/25 dark:border-purple-800/50">
            <CardHeader className="bg-gradient-to-r from-[#F1EDFF] to-[#EFF6FF] dark:from-purple-950/35 dark:to-blue-950/25 border-b border-purple-100/70 dark:border-slate-800 pb-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#6C4CF1]" />
                  Smart Rescheduler
                </CardTitle>
                <CardDescription>
                  Unfinished or unscheduled tasks matched with your open calendar slots
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {suggestions.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="No overdue tasks to reschedule"
                  description="All pending tasks are neatly fitted into your schedule."
                />
              ) : (
                <div className="space-y-3">
                  {suggestions.map((sug, idx) => {
                    const taskId = sug.task?.id || sug.task_id || sug.id
                    const title = sug.task?.title || sug.task_title || sug.title
                    const priority = sug.task?.priority || sug.priority || 'medium'
                    const pStyle = getPriorityStyle(priority)
                    const start = sug.start_time
                    const end = sug.end_time
                    const date = sug.suggested_date || toLocalDateString()

                    return (
                      <div
                        key={taskId || idx}
                        className="p-3.5 rounded-2xl border border-purple-200/70 dark:border-purple-800/40 bg-[#F1EDFF]/50 dark:bg-slate-950/50 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h4>
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${pStyle.pill}`}>
                            {pStyle.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Suggested slot:{' '}
                          <strong className="text-[#10B981] dark:text-emerald-400">
                            {date} · {formatTime12h(start)}
                            {end ? ` – ${formatTime12h(end)}` : ''}
                          </strong>
                        </p>
                        {sug.reason && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{sug.reason}</p>
                        )}
                        <Button
                          size="sm"
                          className="w-full bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6]"
                          loading={applyingId === taskId}
                          onClick={() => handleApplyReschedule(sug)}
                        >
                          Apply to Schedule <ArrowRight className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Create / Edit Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTask ? 'Edit Task' : 'Create Task'}
        description="Assign priority, deadline, and an optional timeblock."
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <Input
            label="Task Title"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="e.g., Finish quarterly report"
            required
          />
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            rows={2}
            placeholder="Optional notes..."
          />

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
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            >
              {TASK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Deadline"
              type="datetime-local"
              value={form.deadline}
              onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
            />
            <Input
              label="Scheduled Date"
              type="date"
              value={form.scheduled_date}
              onChange={(e) => setForm((f) => ({ ...f, scheduled_date: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Start Time"
              type="time"
              value={form.start_time}
              onChange={(e) => {
                const start_time = e.target.value
                const end_time = start_time
                  ? minutesToTime(timeToMinutes(start_time) + (Number(form.estimated_minutes) || 30))
                  : ''
                setForm((f) => ({ ...f, start_time, end_time }))
              }}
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
                  estimated_minutes:
                    f.start_time && end_time
                      ? computeDurationMinutes(f.start_time, end_time)
                      : f.estimated_minutes,
                }))
              }}
            />
            <Input
              label="Estimate (m)"
              type="number"
              min={5}
              max={480}
              value={form.estimated_minutes}
              onChange={(e) => setForm((f) => ({ ...f, estimated_minutes: e.target.value }))}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingTask ? 'Save Task' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
