import React, { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  BellRing,
  Plus,
  Trash2,
  CheckCheck,
  Clock,
  Send,
  Edit3,
} from 'lucide-react'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Input,
  Select,
  Toggle,
  Badge,
  Modal,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from '../components/ui'
import { notificationsApi, extractApiError } from '../lib/api'
import { useToast } from '../context/ToastContext'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const EMPTY_REMINDER = {
  title: '',
  message: '',
  reminder_type: 'habit',
  trigger_time: '08:00',
  days_of_week: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  channel: 'browser',
  is_enabled: true,
}

const REMINDER_TYPE_TONE = {
  habit: 'orange',
  water: 'cyan',
  task: 'emerald',
  summary: 'purple',
  custom: 'pink',
}

export function NotificationsPage() {
  const { success, error: toastError, info } = useToast()
  const navigate = useNavigate()

  const [notifications, setNotifications] = useState([])
  const [reminders, setReminders] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [dispatching, setDispatching] = useState(false)
  const [error, setError] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [savingReminder, setSavingReminder] = useState(false)
  const [reminderForm, setReminderForm] = useState(EMPTY_REMINDER)

  const [pushPermission, setPushPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  )

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [notifRes, remRes] = await Promise.all([
        notificationsApi.list(),
        notificationsApi.listReminders(),
      ])
      setNotifications(Array.isArray(notifRes) ? notifRes : notifRes?.items || notifRes?.notifications || [])
      setReminders(Array.isArray(remRes) ? remRes : remRes?.items || remRes?.reminders || [])
    } catch (err) {
      setError(extractApiError(err, 'Failed to load notifications and reminders.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleMarkRead = async (n) => {
    if (!n.is_read) {
      try {
        await notificationsApi.markRead(n.id)
        setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, is_read: true } : item)))
      } catch {
        // ignore
      }
    }
    if (n.action_url) navigate(n.action_url)
  }

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead()
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })))
      success('All caught up', 'All notifications marked as read.')
    } catch (err) {
      toastError('Error', extractApiError(err))
    }
  }

  const handleDispatchDue = async () => {
    setDispatching(true)
    try {
      const res = await notificationsApi.dispatchDue()
      await loadData()
      const count = res?.dispatched_count ?? res?.created?.length ?? 0
      if (count > 0 && pushPermission === 'granted') {
        new Notification('HabitFlow AI Reminder', {
          body: `${count} due reminder(s) triggered.`,
        })
      }
      success(
        'Checked due reminders',
        count > 0 ? `Dispatched ${count} notification(s).` : 'No due reminders right now.'
      )
    } catch (err) {
      toastError('Dispatch failed', extractApiError(err))
    } finally {
      setDispatching(false)
    }
  }

  const handleEnableBrowserPush = async () => {
    if (typeof Notification === 'undefined') {
      info('Not supported', 'This browser does not support Push Notifications.')
      return
    }
    const perm = await Notification.requestPermission()
    setPushPermission(perm)
    if (perm === 'granted') {
      new Notification('HabitFlow AI Push Ready', {
        body: 'You will now receive browser notifications for habits and hydration.',
      })
      success('Push notifications active')
    }
  }

  const openCreateModal = () => {
    setEditingId(null)
    setReminderForm(EMPTY_REMINDER)
    setModalOpen(true)
  }

  const openEditModal = (rem) => {
    let days = rem.days_of_week
    if (!Array.isArray(days) && typeof rem.days_of_week_json === 'string') {
      try {
        days = JSON.parse(rem.days_of_week_json)
      } catch {
        days = WEEKDAYS
      }
    }
    setEditingId(rem.id)
    setReminderForm({
      title: rem.title || '',
      message: rem.message || '',
      reminder_type: rem.reminder_type || 'habit',
      trigger_time: rem.trigger_time || '08:00',
      days_of_week: Array.isArray(days) ? days : WEEKDAYS,
      channel: rem.channel || 'browser',
      is_enabled: rem.is_enabled ?? true,
    })
    setModalOpen(true)
  }

  const handleSaveReminder = async (e) => {
    e.preventDefault()
    setSavingReminder(true)
    try {
      const payload = {
        ...reminderForm,
        days_of_week_json: JSON.stringify(reminderForm.days_of_week),
      }
      if (editingId) {
        await notificationsApi.updateReminder(editingId, payload)
        success('Reminder updated')
      } else {
        await notificationsApi.createReminder(payload)
        success('Reminder created')
      }
      setModalOpen(false)
      await loadData()
    } catch (err) {
      toastError('Could not save reminder', extractApiError(err))
    } finally {
      setSavingReminder(false)
    }
  }

  const toggleReminderEnabled = async (rem) => {
    try {
      await notificationsApi.updateReminder(rem.id, { is_enabled: !rem.is_enabled })
      setReminders((prev) =>
        prev.map((r) => (r.id === rem.id ? { ...r, is_enabled: !r.is_enabled } : r))
      )
    } catch (err) {
      toastError('Update failed', extractApiError(err))
    }
  }

  const handleDeleteReminder = async (id) => {
    try {
      await notificationsApi.deleteReminder(id)
      setReminders((prev) => prev.filter((r) => r.id !== id))
      success('Reminder deleted')
    } catch (err) {
      toastError('Delete failed', extractApiError(err))
    }
  }

  const toggleDay = (day) => {
    setReminderForm((prev) => ({
      ...prev,
      days_of_week: prev.days_of_week.includes(day)
        ? prev.days_of_week.filter((d) => d !== day)
        : [...prev.days_of_week, day],
    }))
  }

  const filteredNotifications =
    filter === 'unread' ? notifications.filter((n) => !n.is_read) : notifications

  if (loading) {
    return <LoadingSpinner label="Loading notifications & reminders..." />
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Vibrant Coral/Orange/Pink Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#F97316] via-[#EC4899] to-[#6C4CF1] p-6 sm:p-7 text-white shadow-glow-orange flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Notifications & Reminders
          </h1>
          <p className="text-sm text-orange-50 mt-0.5">
            Stay on track with habit alerts, hydration nudges, and daily schedule summaries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pushPermission !== 'granted' && pushPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={handleEnableBrowserPush}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-2 text-xs font-bold text-white backdrop-blur-sm transition-all"
            >
              <BellRing className="w-4 h-4" />
              Enable Browser Push
            </button>
          )}
          <button
            type="button"
            disabled={dispatching}
            onClick={handleDispatchDue}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-2 text-xs font-bold text-white backdrop-blur-sm transition-all disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {dispatching ? 'Checking...' : 'Check Due Reminders'}
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#EC4899] hover:bg-orange-50 px-3.5 py-2 text-xs font-extrabold shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            New Reminder
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Notifications Feed */}
        <div className="lg:col-span-7 space-y-4">
          <Card accent="orange">
            <CardHeader>
              <div>
                <CardTitle>Notification Inbox</CardTitle>
                <CardDescription>Real-time alerts from your schedules, tasks, and habits.</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl border border-indigo-100 dark:border-indigo-500/25 p-0.5 bg-[#F7F8FC] dark:bg-[#0B1022]">
                  {['all', 'unread'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFilter(mode)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-all ${
                        filter === mode
                          ? 'bg-gradient-to-r from-[#F97316] to-[#EC4899] text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                {notifications.some((n) => !n.is_read) && (
                  <Button variant="ghost" size="sm" onClick={handleMarkAllRead}>
                    <CheckCheck className="w-4 h-4" />
                    Read all
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {filteredNotifications.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
                  description="Trigger due reminders or complete habits to see activity alerts here."
                />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-indigo-500/15">
                  {filteredNotifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => handleMarkRead(n)}
                      className={`py-3.5 px-3 -mx-3 rounded-2xl cursor-pointer transition-colors hover:bg-[#F1EDFF]/50 dark:hover:bg-indigo-950/40 flex items-start gap-3 ${
                        !n.is_read ? 'bg-[#FDF2F8]/60 dark:bg-[#EC4899]/10' : ''
                      }`}
                    >
                      <div
                        className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                          !n.is_read
                            ? 'bg-gradient-to-r from-[#F97316] to-[#EC4899]'
                            : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {n.title}
                          </p>
                          {n.notification_type && <Badge tone="orange">{n.notification_type}</Badge>}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                          {n.message}
                        </p>
                        {n.created_at && (
                          <p className="text-[11px] text-slate-400 mt-1.5">
                            {new Date(n.created_at).toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Custom Reminders */}
        <div className="lg:col-span-5 space-y-4">
          <Card accent="purple">
            <CardHeader>
              <div>
                <CardTitle>Scheduled Reminders</CardTitle>
                <CardDescription>Recurring habit, water, and briefing alerts.</CardDescription>
              </div>
              <Badge tone="purple">{reminders.length}</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {reminders.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="No custom reminders"
                  description="Create reminders for hydration, stretch breaks, or evening reflection."
                  actionLabel="Add Reminder"
                  onAction={openCreateModal}
                />
              ) : (
                reminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="rounded-2xl border border-indigo-100/90 dark:border-indigo-500/20 p-3.5 space-y-2.5 bg-gradient-to-br from-[#F7F8FC] to-white dark:from-[#0B1022]/80 dark:to-[#131B31] hover:border-[#6C4CF1]/40 transition-all"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold truncate">{rem.title}</p>
                          <Badge tone={REMINDER_TYPE_TONE[rem.reminder_type] || 'brand'}>
                            {rem.reminder_type || 'habit'}
                          </Badge>
                        </div>
                        {rem.message && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                            {rem.message}
                          </p>
                        )}
                      </div>
                      <Toggle
                        checked={Boolean(rem.is_enabled)}
                        onChange={() => toggleReminderEnabled(rem)}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Clock className="w-3.5 h-3.5 text-[#6C4CF1]" />
                        <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                          {rem.trigger_time}
                        </span>
                        <span>·</span>
                        <span className="capitalize">{rem.channel || 'browser'}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(rem)}
                          className="p-1.5 rounded-xl text-slate-400 hover:text-[#6C4CF1] hover:bg-[#F1EDFF] dark:hover:bg-indigo-950/60"
                          title="Edit reminder"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReminder(rem.id)}
                          className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Delete reminder"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Create / Edit Reminder Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Reminder' : 'Create Custom Reminder'}
        description="Configure when and how HabitFlow reminds you."
      >
        <form onSubmit={handleSaveReminder} className="space-y-4">
          <Input
            label="Title"
            placeholder="e.g., Drink Water & Stretch"
            value={reminderForm.title}
            onChange={(e) => setReminderForm((f) => ({ ...f, title: e.target.value }))}
            required
          />
          <Input
            label="Message"
            placeholder="Take 2 minutes to hydrate and reset posture."
            value={reminderForm.message}
            onChange={(e) => setReminderForm((f) => ({ ...f, message: e.target.value }))}
          />
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Time"
              type="time"
              value={reminderForm.trigger_time}
              onChange={(e) => setReminderForm((f) => ({ ...f, trigger_time: e.target.value }))}
              required
            />
            <Select
              label="Type"
              value={reminderForm.reminder_type}
              onChange={(e) => setReminderForm((f) => ({ ...f, reminder_type: e.target.value }))}
            >
              <option value="habit">Habit</option>
              <option value="water">Hydration</option>
              <option value="task">Task</option>
              <option value="summary">Summary</option>
              <option value="custom">Custom</option>
            </Select>
            <Select
              label="Channel"
              value={reminderForm.channel}
              onChange={(e) => setReminderForm((f) => ({ ...f, channel: e.target.value }))}
            >
              <option value="browser">Browser</option>
              <option value="email">Email</option>
              <option value="both">Both</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Days of Week
            </label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day) => {
                const selected = reminderForm.days_of_week.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition-all ${
                      selected
                        ? 'border-transparent bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6] text-white shadow-sm'
                        : 'border-slate-200 dark:border-indigo-500/25 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {day}
                  </button>
                )
              })}
            </div>
          </div>

          <Toggle
            checked={reminderForm.is_enabled}
            onChange={(val) => setReminderForm((f) => ({ ...f, is_enabled: val }))}
            label="Reminder Active"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingReminder} variant="orange">
              {editingId ? 'Save Changes' : 'Create Reminder'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
