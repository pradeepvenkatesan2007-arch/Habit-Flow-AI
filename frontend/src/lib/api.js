import axios from 'axios'

export const TOKEN_STORAGE_KEY = 'habitflow_access_token'

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
})

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

export function extractApiError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback
  const data = error.response?.data
  if (typeof data?.detail === 'string') return data.detail
  if (Array.isArray(data?.detail)) {
    return data.detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : ''
        return field ? `${field}: ${item.msg}` : item.msg
      })
      .join(' · ')
  }
  if (typeof data?.message === 'string') return data.message
  if (typeof error.message === 'string' && error.message !== 'Network Error') return error.message
  if (error.message === 'Network Error') {
    return 'Unable to reach the HabitFlow server. Make sure the backend is running on port 8000.'
  }
  return fallback
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const currentPath = window.location.pathname
      const isAuthRoute = ['/login', '/register', '/forgot-password', '/reset-password'].includes(currentPath)
      if (!isAuthRoute && localStorage.getItem(TOKEN_STORAGE_KEY)) {
        localStorage.removeItem(TOKEN_STORAGE_KEY)
        window.dispatchEvent(new CustomEvent('habitflow:unauthorized'))
      }
    }
    error.friendlyMessage = extractApiError(error)
    return Promise.reject(error)
  }
)

export const authApi = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  googleLogin: (payload) => api.post('/auth/google', payload).then((r) => r.data),
  forgotPassword: (payload) => api.post('/auth/forgot-password', payload).then((r) => r.data),
  resetPassword: (payload) => api.post('/auth/reset-password', payload).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
}

export const profileApi = {
  getProfile: () => api.get('/profile').then((r) => r.data),
  updateProfile: (payload) => api.put('/profile', payload).then((r) => r.data),
  getPreferences: () => api.get('/preferences').then((r) => r.data),
  updatePreferences: (payload) => api.put('/preferences', payload).then((r) => r.data),
  submitOnboarding: (payload) => api.post('/onboarding', payload).then((r) => r.data),
}

export const notificationsApi = {
  list: (params) => api.get('/notifications', { params }).then((r) => r.data),
  markRead: (id) => api.post(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => api.post('/notifications/read-all').then((r) => r.data),
  listReminders: () => api.get('/notifications/reminders').then((r) => r.data),
  createReminder: (payload) => api.post('/notifications/reminders', payload).then((r) => r.data),
  updateReminder: (id, payload) => api.put(`/notifications/reminders/${id}`, payload).then((r) => r.data),
  deleteReminder: (id) => api.delete(`/notifications/reminders/${id}`).then((r) => r.data),
  dispatchDue: () => api.post('/notifications/dispatch-due').then((r) => r.data),
}

export const platformApi = {
  health: () => api.get('/health').then((r) => r.data),
  announcements: () => api.get('/announcements').then((r) => r.data),
  reportIssue: (payload) => api.post('/issues', payload).then((r) => r.data),
  logFocusSession: (payload) => api.post('/wellness/focus-sessions', payload).then((r) => r.data),
}

export const schedulesApi = {
  getToday: () => api.get('/schedules/today').then((r) => r.data),
  getRange: (start, end) =>
    api.get('/schedules/range', { params: { start, end } }).then((r) => r.data),
  generate: (payload = {}) => api.post('/schedules/generate', payload).then((r) => r.data),
  createActivity: (payload) => api.post('/schedules/activities', payload).then((r) => r.data),
  updateActivity: (id, payload) => api.put(`/schedules/activities/${id}`, payload).then((r) => r.data),
  deleteActivity: (id) => api.delete(`/schedules/activities/${id}`).then((r) => r.data),
  getFreeSlots: (date, minMinutes = 30) =>
    api
      .get('/schedules/free-slots', { params: { date, min_minutes: minMinutes } })
      .then((r) => r.data),
}

export const habitsApi = {
  getCategories: () => api.get('/habits/categories').then((r) => r.data),
  list: (params) => api.get('/habits', { params }).then((r) => r.data),
  create: (payload) => api.post('/habits', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/habits/${id}`, payload).then((r) => r.data),
  delete: (id) => api.delete(`/habits/${id}`).then((r) => r.data),
  complete: (id, payload = {}) => api.post(`/habits/${id}/complete`, payload).then((r) => r.data),
  getGamification: () => api.get('/habits/gamification').then((r) => r.data),
}

export const tasksApi = {
  list: (params) => api.get('/tasks', { params }).then((r) => r.data),
  create: (payload) => api.post('/tasks', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/tasks/${id}`, payload).then((r) => r.data),
  delete: (id) => api.delete(`/tasks/${id}`).then((r) => r.data),
  complete: (id) => api.post(`/tasks/${id}/complete`).then((r) => r.data),
  getRescheduleSuggestions: () =>
    api.get('/tasks/reschedule-suggestions').then((r) => r.data),
  applyReschedule: (id, payload) =>
    api.post(`/tasks/${id}/apply-reschedule`, payload).then((r) => r.data),
}

export const aiApi = {
  chat: (payload) => api.post('/ai/chat', payload).then((r) => r.data),
  getRecommendations: () => api.get('/ai/recommendations').then((r) => r.data),
  approveRecommendation: (id) =>
    api.post(`/ai/recommendations/${id}/approve`).then((r) => r.data),
  rejectRecommendation: (id) =>
    api.post(`/ai/recommendations/${id}/reject`).then((r) => r.data),
  suggestHabits: (payload = {}) => api.post('/ai/suggest-habits', payload).then((r) => r.data),
  generateWeeklyPlan: (payload = {}) => api.post('/ai/weekly-plan', payload).then((r) => r.data),
}

export const analyticsApi = {
  getDashboard: () => api.get('/analytics/dashboard').then((r) => r.data),
  getDetailed: (range = '7d') =>
    api.get('/analytics/detailed', { params: { range } }).then((r) => r.data),
  generateReport: (reportType = 'weekly') =>
    api.post('/analytics/reports/generate', null, { params: { report_type: reportType } }).then((r) => r.data),
  getReports: () => api.get('/analytics/reports').then((r) => r.data),
  exportPdf: async () => {
    const response = await api.get('/analytics/export-pdf', { responseType: 'blob' })
    const blob = new Blob([response.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const disposition = response.headers?.['content-disposition'] || ''
    const match = disposition.match(/filename="?([^"]+)"?/)
    link.download = match ? match[1] : `habitflow-report-${new Date().toISOString().slice(0, 10)}.pdf`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => window.URL.revokeObjectURL(url), 1000)
    return true
  },
}

export const wellnessApi = {
  listGoals: () => api.get('/wellness/goals').then((r) => r.data),
  createGoal: (payload) => api.post('/wellness/goals', payload).then((r) => r.data),
  updateGoal: (id, payload) => api.put(`/wellness/goals/${id}`, payload).then((r) => r.data),
  deleteGoal: (id) => api.delete(`/wellness/goals/${id}`).then((r) => r.data),
  listJournals: () => api.get('/wellness/journals').then((r) => r.data),
  saveJournal: (payload) => api.post('/wellness/journals', payload).then((r) => r.data),
  updateJournal: (id, payload) => api.put(`/wellness/journals/${id}`, payload).then((r) => r.data),
  listFocusSessions: () => api.get('/wellness/focus-sessions').then((r) => r.data),
  createFocusSession: (payload) => api.post('/wellness/focus-sessions', payload).then((r) => r.data),
}

export const adminApi = {
  getStats: () => api.get('/admin/stats').then((r) => r.data),
  listCategories: () => api.get('/admin/categories').then((r) => r.data),
  createCategory: (payload) => api.post('/admin/categories', payload).then((r) => r.data),
  updateCategory: (id, payload) => api.put(`/admin/categories/${id}`, payload).then((r) => r.data),
  deleteCategory: (id) => api.delete(`/admin/categories/${id}`).then((r) => r.data),
  listIssues: () => api.get('/admin/issues').then((r) => r.data),
  updateIssue: (id, payload) => api.put(`/admin/issues/${id}`, payload).then((r) => r.data),
  listAnnouncements: () => api.get('/admin/announcements').then((r) => r.data),
  createAnnouncement: (payload) => api.post('/admin/announcements', payload).then((r) => r.data),
  deleteAnnouncement: (id) => api.delete(`/admin/announcements/${id}`).then((r) => r.data),
}

export default api
