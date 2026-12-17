/**
 * Shared date, time, color-system, and response helpers for HabitFlow AI.
 */

export function toLocalDateString(dateObj = new Date()) {
  const y = dateObj.getFullYear()
  const m = String(dateObj.getMonth() + 1).padStart(2, '0')
  const d = String(dateObj.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseDateString(dateStr) {
  if (!dateStr) return new Date()
  const [y, m, d] = String(dateStr).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return new Date()
  return new Date(y, m - 1, d)
}

export function addDays(dateStr, delta) {
  const d = parseDateString(dateStr)
  d.setDate(d.getDate() + delta)
  return toLocalDateString(d)
}

export function timeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return 0
  const [h, m] = hhmm.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return 0
  return h * 60 + m
}

export function minutesToTime(totalMinutes) {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440
  const h = String(Math.floor(clamped / 60)).padStart(2, '0')
  const m = String(clamped % 60).padStart(2, '0')
  return `${h}:${m}`
}

export function formatTime12h(hhmm) {
  if (!hhmm) return ''
  const [hRaw, mRaw] = String(hhmm).split(':')
  const h = Number(hRaw)
  const m = Number(mRaw)
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm
  const period = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`
}

export function computeDurationMinutes(startTime, endTime) {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime)
  return diff > 0 ? diff : 30
}

export function getWeekDates(anchorDateStr) {
  const anchor = parseDateString(anchorDateStr)
  const day = anchor.getDay() // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day
  const monday = new Date(anchor)
  monday.setDate(anchor.getDate() + diffToMon)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    return toLocalDateString(d)
  })
}

export function getMonthGridDates(anchorDateStr) {
  const anchor = parseDateString(anchorDateStr)
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  const firstDay = new Date(year, month, 1)
  const startOffset = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1
  const gridStart = new Date(year, month, 1 - startOffset)
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart)
    d.setDate(gridStart.getDate() + i)
    return {
      date: toLocalDateString(d),
      dayNumber: d.getDate(),
      inCurrentMonth: d.getMonth() === month,
    }
  })
}

export function priorityTone(priority) {
  switch ((priority || '').toLowerCase()) {
    case 'high':
    case 'critical':
      return 'danger'
    case 'medium':
      return 'warning'
    case 'low':
      return 'success'
    default:
      return 'neutral'
  }
}

export function extractArray(data, keys = ['items', 'results', 'data']) {
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return []
  for (const k of keys) {
    if (Array.isArray(data[k])) return data[k]
  }
  return []
}

export function extractConflictsFromError(err) {
  const detail = err?.response?.data?.detail
  const topConflicts = err?.response?.data?.conflicts
  if (Array.isArray(topConflicts)) return topConflicts
  if (detail && typeof detail === 'object' && Array.isArray(detail.conflicts)) return detail.conflicts
  return []
}

/**
 * Consistent global category color system for HabitFlow AI (Light & Dark mode safe).
 */
export function getCategoryStyle(categoryName = '') {
  const key = String(categoryName || '').toLowerCase()

  if (key.includes('fitness') || key.includes('exercise') || key.includes('workout')) {
    return {
      hex: '#F97316',
      gradient: 'from-[#F97316] to-[#F59E0B]',
      pill: 'bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/50',
      surface: 'bg-[#FFF7ED]/80 dark:bg-orange-950/20 border-orange-200/70 dark:border-orange-800/40',
      iconBg: 'bg-[#F97316] text-white',
      ring: 'ring-orange-500/30',
    }
  }
  if (key.includes('health')) {
    return {
      hex: '#10B981',
      gradient: 'from-[#10B981] to-[#14B8A6]',
      pill: 'bg-[#ECFDF5] text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50',
      surface: 'bg-[#ECFDF5]/80 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-800/40',
      iconBg: 'bg-[#10B981] text-white',
      ring: 'ring-emerald-500/30',
    }
  }
  if (key.includes('learning') || key.includes('education') || key.includes('study')) {
    return {
      hex: '#3B82F6',
      gradient: 'from-[#3B82F6] to-[#06B6D4]',
      pill: 'bg-[#EFF6FF] text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/50',
      surface: 'bg-[#EFF6FF]/80 dark:bg-blue-950/20 border-blue-200/70 dark:border-blue-800/40',
      iconBg: 'bg-[#3B82F6] text-white',
      ring: 'ring-blue-500/30',
    }
  }
  if (key.includes('career') || key.includes('work')) {
    return {
      hex: '#6C4CF1',
      gradient: 'from-[#6C4CF1] to-[#3B82F6]',
      pill: 'bg-[#F1EDFF] text-[#5B3CE0] border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/50',
      surface: 'bg-[#F1EDFF]/80 dark:bg-purple-950/20 border-purple-200/70 dark:border-purple-800/40',
      iconBg: 'bg-[#6C4CF1] text-white',
      ring: 'ring-purple-500/30',
    }
  }
  if (key.includes('productivity') || key.includes('focus')) {
    return {
      hex: '#06B6D4',
      gradient: 'from-[#06B6D4] to-[#3B82F6]',
      pill: 'bg-cyan-50 text-cyan-700 border-cyan-200/80 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800/50',
      surface: 'bg-cyan-50/70 dark:bg-cyan-950/20 border-cyan-200/70 dark:border-cyan-800/40',
      iconBg: 'bg-[#06B6D4] text-white',
      ring: 'ring-cyan-500/30',
    }
  }
  if (key.includes('mental') || key.includes('wellness') || key.includes('rest') || key.includes('spiritual')) {
    return {
      hex: '#EC4899',
      gradient: 'from-[#EC4899] to-[#6C4CF1]',
      pill: 'bg-[#FDF2F8] text-pink-700 border-pink-200/80 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800/50',
      surface: 'bg-[#FDF2F8]/80 dark:bg-pink-950/20 border-pink-200/70 dark:border-pink-800/40',
      iconBg: 'bg-[#EC4899] text-white',
      ring: 'ring-pink-500/30',
    }
  }
  if (key.includes('financ')) {
    return {
      hex: '#059669',
      gradient: 'from-[#059669] to-[#10B981]',
      pill: 'bg-[#ECFDF5] text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50',
      surface: 'bg-[#ECFDF5]/80 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-800/40',
      iconBg: 'bg-[#059669] text-white',
      ring: 'ring-emerald-500/30',
    }
  }
  if (key.includes('meal') || key.includes('lifestyle') || key.includes('break')) {
    return {
      hex: '#14B8A6',
      gradient: 'from-[#14B8A6] to-[#06B6D4]',
      pill: 'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/50',
      surface: 'bg-teal-50/70 dark:bg-teal-950/20 border-teal-200/70 dark:border-teal-800/40',
      iconBg: 'bg-[#14B8A6] text-white',
      ring: 'ring-teal-500/30',
    }
  }
  // Personal Development / Default
  return {
    hex: '#6366F1',
    gradient: 'from-[#6366F1] to-[#6C4CF1]',
    pill: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/50',
    surface: 'bg-[#F1EDFF]/60 dark:bg-indigo-950/20 border-indigo-200/70 dark:border-indigo-800/40',
    iconBg: 'bg-[#6366F1] text-white',
    ring: 'ring-indigo-500/30',
  }
}

export function getPriorityStyle(priority = 'medium') {
  switch (String(priority || '').toLowerCase()) {
    case 'high':
    case 'critical':
      return {
        label: 'High',
        hex: '#F43F5E',
        pill: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
        dot: 'bg-[#F43F5E]',
      }
    case 'low':
      return {
        label: 'Low',
        hex: '#10B981',
        pill: 'bg-[#ECFDF5] text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
        dot: 'bg-[#10B981]',
      }
    default:
      return {
        label: 'Medium',
        hex: '#F59E0B',
        pill: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
        dot: 'bg-[#F59E0B]',
      }
  }
}

export function getTaskStatusStyle(task) {
  if (!task) {
    return {
      label: 'Pending',
      pill: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
    }
  }
  if (task.status === 'completed') {
    return {
      label: 'Completed',
      pill: 'bg-[#ECFDF5] text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
    }
  }
  const todayStr = toLocalDateString()
  const isPastScheduled = task.scheduled_date && String(task.scheduled_date).slice(0, 10) < todayStr
  const isPastDeadline = task.deadline && new Date(task.deadline).getTime() < Date.now()
  if (isPastScheduled || isPastDeadline) {
    return {
      label: 'Overdue',
      pill: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
    }
  }
  if (task.status === 'in_progress' || task.status === 'rescheduled') {
    return {
      label: task.status === 'rescheduled' ? 'Rescheduled' : 'In Progress',
      pill: 'bg-[#EFF6FF] text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/60',
    }
  }
  return {
    label: 'Pending',
    pill: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  }
}
