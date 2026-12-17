import React, { useEffect, useState, useCallback, useRef } from 'react'
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  LayoutDashboard,
  CalendarDays,
  Flame,
  CheckSquare,
  Sparkles,
  BarChart3,
  HeartHandshake,
  Bell,
  Settings,
  ShieldCheck,
  Sun,
  Moon,
  Timer,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  LogOut,
  User,
  CheckCheck,
  Megaphone,
  Palmtree,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { useToast } from '../../context/ToastContext'
import { notificationsApi, platformApi } from '../../lib/api'
import { Badge } from '../ui'
import { QuickFocusModal } from './QuickFocusModal'

const NAV_ITEMS = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    activeBg: 'bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6] shadow-glow-purple',
    iconPill: 'bg-[#F1EDFF] text-[#6C4CF1] dark:bg-[#6C4CF1]/20 dark:text-[#AC90FC]',
    hoverBg: 'hover:bg-[#F1EDFF]/70 dark:hover:bg-[#6C4CF1]/10',
    mobileActive: 'text-[#6C4CF1] dark:text-[#AC90FC]',
  },
  {
    to: '/schedule',
    label: 'Schedule',
    icon: CalendarDays,
    activeBg: 'bg-gradient-to-r from-[#3B82F6] to-[#06B6D4] shadow-glow-blue',
    iconPill: 'bg-[#EFF6FF] text-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-blue-400',
    hoverBg: 'hover:bg-[#EFF6FF]/80 dark:hover:bg-[#3B82F6]/10',
    mobileActive: 'text-[#3B82F6] dark:text-blue-400',
  },
  {
    to: '/habits',
    label: 'Habits',
    icon: Flame,
    activeBg: 'bg-gradient-to-r from-[#F59E0B] to-[#F97316] shadow-glow-orange',
    iconPill: 'bg-amber-50 text-[#F59E0B] dark:bg-amber-500/20 dark:text-amber-400',
    hoverBg: 'hover:bg-amber-50/80 dark:hover:bg-amber-500/10',
    mobileActive: 'text-[#F59E0B] dark:text-amber-400',
  },
  {
    to: '/tasks',
    label: 'Tasks',
    icon: CheckSquare,
    activeBg: 'bg-gradient-to-r from-[#10B981] to-[#14B8A6] shadow-glow-emerald',
    iconPill: 'bg-[#ECFDF5] text-[#10B981] dark:bg-[#10B981]/20 dark:text-emerald-400',
    hoverBg: 'hover:bg-[#ECFDF5]/80 dark:hover:bg-[#10B981]/10',
    mobileActive: 'text-[#10B981] dark:text-emerald-400',
  },
  {
    to: '/assistant',
    label: 'AI Assistant',
    icon: Sparkles,
    activeBg: 'bg-gradient-to-r from-[#EC4899] to-[#6C4CF1] shadow-glow-pink',
    iconPill: 'bg-[#FDF2F8] text-[#EC4899] dark:bg-[#EC4899]/20 dark:text-pink-400',
    hoverBg: 'hover:bg-[#FDF2F8]/80 dark:hover:bg-[#EC4899]/10',
    mobileActive: 'text-[#EC4899] dark:text-pink-400',
  },
  {
    to: '/analytics',
    label: 'Analytics',
    icon: BarChart3,
    activeBg: 'bg-gradient-to-r from-[#06B6D4] to-[#3B82F6] shadow-glow-cyan',
    iconPill: 'bg-cyan-50 text-[#06B6D4] dark:bg-cyan-500/20 dark:text-cyan-400',
    hoverBg: 'hover:bg-cyan-50/80 dark:hover:bg-cyan-500/10',
    mobileActive: 'text-[#06B6D4] dark:text-cyan-400',
  },
  {
    to: '/wellness',
    label: 'Wellness',
    icon: HeartHandshake,
    activeBg: 'bg-gradient-to-r from-[#F43F5E] to-[#EC4899] shadow-glow-pink',
    iconPill: 'bg-rose-50 text-[#F43F5E] dark:bg-rose-500/20 dark:text-rose-400',
    hoverBg: 'hover:bg-rose-50/80 dark:hover:bg-rose-500/10',
    mobileActive: 'text-[#F43F5E] dark:text-rose-400',
  },
  {
    to: '/notifications',
    label: 'Notifications',
    icon: Bell,
    activeBg: 'bg-gradient-to-r from-[#F97316] to-[#EC4899] shadow-glow-orange',
    iconPill: 'bg-orange-50 text-[#F97316] dark:bg-orange-500/20 dark:text-orange-400',
    hoverBg: 'hover:bg-orange-50/80 dark:hover:bg-orange-500/10',
    mobileActive: 'text-[#F97316] dark:text-orange-400',
  },
  {
    to: '/settings',
    label: 'Settings',
    icon: Settings,
    activeBg: 'bg-gradient-to-r from-[#6366F1] to-[#6C4CF1] shadow-glow-purple',
    iconPill: 'bg-indigo-50 text-[#6366F1] dark:bg-indigo-500/20 dark:text-indigo-400',
    hoverBg: 'hover:bg-indigo-50/80 dark:hover:bg-indigo-500/10',
    mobileActive: 'text-[#6366F1] dark:text-indigo-400',
  },
]

const ADMIN_NAV_ITEM = {
  to: '/admin',
  label: 'Admin',
  icon: ShieldCheck,
  isAdmin: true,
  activeBg: 'bg-gradient-to-r from-[#6C4CF1] to-[#EC4899] shadow-glow-purple',
  iconPill: 'bg-[#F1EDFF] text-[#6C4CF1] dark:bg-[#6C4CF1]/25 dark:text-[#CBB9FE]',
  hoverBg: 'hover:bg-[#F1EDFF]/80 dark:hover:bg-[#6C4CF1]/15',
  mobileActive: 'text-[#6C4CF1] dark:text-[#CBB9FE]',
}

export function AppShell({ children }) {
  const { user, profile, preferences, logout } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { info, success } = useToast()
  const location = useLocation()
  const navigate = useNavigate()

  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('habitflow_sidebar_collapsed') === 'true'
  )
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [focusModalOpen, setFocusModalOpen] = useState(false)

  const [now, setNow] = useState(() => new Date())
  const [notifications, setNotifications] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState(false)
  const [notifPermission, setNotifPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  )

  const [timerState, setTimerState] = useState({
    mode: 'pomodoro',
    durationMinutes: 25,
    secondsLeft: 25 * 60,
    running: false,
    title: 'Deep Focus Block',
    startedAt: null,
  })

  const notifRef = useRef(null)
  const userMenuRef = useRef(null)

  useEffect(() => {
    localStorage.setItem('habitflow_sidebar_collapsed', String(collapsed))
  }, [collapsed])

  useEffect(() => {
    setMobileMenuOpen(false)
    setNotifOpen(false)
    setUserMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!timerState.running) return
    const id = setInterval(() => {
      setTimerState((prev) => {
        if (!prev.running) return prev
        if (prev.secondsLeft <= 1) {
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('HabitFlow AI — Focus Complete!', {
              body: `${prev.title || 'Focus session'} (${prev.durationMinutes} min) finished.`,
            })
          }
          success('Focus timer complete!', `${prev.title || 'Session'} finished. Open timer to log it.`)
          return { ...prev, secondsLeft: 0, running: false }
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 }
      })
    }, 1000)
    return () => clearInterval(id)
  }, [timerState.running, success])

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await notificationsApi.list()
      const items = Array.isArray(data) ? data : data?.items || data?.notifications || []
      setNotifications(items)
    } catch {
      // Silently tolerate transient errors
    }
  }, [])

  useEffect(() => {
    fetchNotifications()
    const id = setInterval(fetchNotifications, 60000)
    return () => clearInterval(id)
  }, [fetchNotifications])

  useEffect(() => {
    platformApi
      .announcements()
      .then((data) => {
        const items = Array.isArray(data) ? data : data?.items || data?.announcements || []
        setAnnouncements(items)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false)
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) setUserMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const unreadCount = notifications.filter((n) => !n.is_read).length

  const handleMarkRead = async (n) => {
    if (!n.is_read) {
      try {
        await notificationsApi.markRead(n.id)
        setNotifications((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, is_read: true } : item))
        )
      } catch {
        // ignore
      }
    }
    if (n.action_url) {
      navigate(n.action_url)
    }
    setNotifOpen(false)
  }

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead()
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })))
    } catch {
      // ignore
    }
  }

  const requestPushPermission = async () => {
    if (typeof Notification === 'undefined') {
      info('Browser notifications unavailable', 'Your browser does not support Push Notifications.')
      return
    }
    const result = await Notification.requestPermission()
    setNotifPermission(result)
    if (result === 'granted') {
      new Notification('HabitFlow AI Notifications Enabled', {
        body: 'You will receive timely habit, hydration, and schedule reminders.',
      })
      success('Browser notifications enabled')
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const displayName =
    profile?.full_name || user?.full_name || user?.email?.split('@')[0] || 'HabitFlow User'
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')

  const navItems = user?.role === 'admin' ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS

  const timerLabel = `${String(Math.floor(timerState.secondsLeft / 60)).padStart(2, '0')}:${String(
    timerState.secondsLeft % 60
  ).padStart(2, '0')}`

  const activeAnnouncement = !dismissedAnnouncement && announcements.length > 0 ? announcements[0] : null

  return (
    <div className="min-h-screen flex bg-[#F7F8FC] dark:bg-[#0B1022] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col sticky top-0 h-screen border-r border-indigo-100/80 dark:border-indigo-500/20 bg-white/95 dark:bg-[#131B31]/95 backdrop-blur-md transition-all duration-200 z-30 ${
          collapsed ? 'w-[84px]' : 'w-64'
        }`}
      >
        <div className="flex items-center justify-between h-16 px-4 border-b border-indigo-100/70 dark:border-indigo-500/15">
          <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] flex items-center justify-center text-white shadow-glow-purple shrink-0 group-hover:scale-105 transition-transform">
              <Sparkles className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="leading-tight truncate">
                <span className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white">
                  HabitFlow
                </span>
                <span className="ml-1 text-xs font-extrabold bg-gradient-to-r from-[#6C4CF1] to-[#EC4899] bg-clip-text text-transparent">
                  AI
                </span>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-[#6C4CF1] dark:hover:text-indigo-300 hover:bg-[#F1EDFF] dark:hover:bg-indigo-950/60 transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm font-semibold transition-all duration-200 ${
                    isActive
                      ? `${item.activeBg} text-white`
                      : `text-slate-600 dark:text-slate-300 ${item.hoverBg} hover:text-slate-900 dark:hover:text-white`
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                        isActive ? 'bg-white/20 text-white' : item.iconPill
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    {!collapsed && (
                      <span className="flex-1 truncate flex items-center justify-between gap-2">
                        <span>{item.label}</span>
                        {item.isAdmin && (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-[#F1EDFF] text-[#6C4CF1] dark:bg-[#6C4CF1]/25 dark:text-[#CBB9FE]'
                            }`}
                          >
                            Admin
                          </span>
                        )}
                        {item.to === '/notifications' && unreadCount > 0 && (
                          <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-sm">
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>

        <div className="p-3 border-t border-indigo-100/70 dark:border-indigo-500/15">
          {!collapsed && preferences?.vacation_mode && (
            <div className="mb-2.5 flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-500/15 dark:to-orange-500/15 border border-amber-200/80 dark:border-amber-500/30 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Palmtree className="w-4 h-4 shrink-0 text-amber-500" />
              <span>Vacation Mode On</span>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="group w-full flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            title={collapsed ? 'Sign out' : undefined}
          >
            <span className="w-8 h-8 rounded-xl bg-rose-50 text-rose-500 dark:bg-rose-500/15 dark:text-rose-400 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
              <LogOut className="w-4 h-4" />
            </span>
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-[#0B1022]/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative z-10 w-72 max-w-[82vw] h-full bg-white dark:bg-[#131B31] border-r border-indigo-100 dark:border-indigo-500/20 flex flex-col"
            >
              <div className="flex items-center justify-between h-16 px-4 border-b border-indigo-100/70 dark:border-indigo-500/15">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] flex items-center justify-center text-white shadow-glow-purple">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <span className="font-extrabold text-base">HabitFlow AI</span>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:bg-[#F1EDFF] dark:hover:bg-indigo-950/60"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `group flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm font-semibold transition-all ${
                          isActive
                            ? `${item.activeBg} text-white`
                            : `text-slate-600 dark:text-slate-300 ${item.hoverBg}`
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              isActive ? 'bg-white/20 text-white' : item.iconPill
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="flex-1">{item.label}</span>
                          {item.isAdmin && <Badge tone="purple">Admin</Badge>}
                          {item.to === '/notifications' && unreadCount > 0 && (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white">
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  )
                })}
              </nav>
              <div className="p-3 border-t border-indigo-100/70 dark:border-indigo-500/15">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {activeAnnouncement && (
          <div className="bg-gradient-to-r from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] text-white px-4 py-2 text-xs sm:text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="w-4 h-4 shrink-0" />
              <span className="font-bold truncate">{activeAnnouncement.title}:</span>
              <span className="truncate opacity-95">
                {activeAnnouncement.message || activeAnnouncement.content}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedAnnouncement(true)}
              className="p-1 rounded-lg hover:bg-white/15 shrink-0"
              aria-label="Dismiss announcement"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Topbar */}
        <header className="sticky top-0 z-20 h-16 border-b border-indigo-100/80 dark:border-indigo-500/20 bg-white/85 dark:bg-[#131B31]/85 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-[#6C4CF1] dark:text-indigo-300 bg-[#F1EDFF] dark:bg-indigo-950/60"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2.5">
              <div className="h-8 w-1 rounded-full bg-gradient-to-b from-[#6C4CF1] to-[#3B82F6]" />
              <div className="flex flex-col">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6C4CF1] dark:text-indigo-300">
                  {now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
                </span>
                <span className="text-sm font-extrabold text-slate-800 dark:text-white">
                  {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Quick Focus Trigger */}
            <button
              type="button"
              onClick={() => setFocusModalOpen(true)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition-all hover:-translate-y-0.5 ${
                timerState.running
                  ? 'border-transparent bg-gradient-to-r from-[#10B981] to-[#14B8A6] text-white shadow-glow-emerald animate-pulse-slow'
                  : 'border-indigo-200/80 dark:border-indigo-500/30 bg-[#F1EDFF]/70 dark:bg-[#6C4CF1]/15 text-[#6C4CF1] dark:text-[#CBB9FE] hover:bg-[#F1EDFF]'
              }`}
              title="Quick Focus Timer"
            >
              <Timer className="w-4 h-4" />
              <span className="hidden sm:inline">{timerState.running ? timerLabel : 'Focus'}</span>
              {timerState.running && <span className="sm:hidden font-mono">{timerLabel}</span>}
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-500/25 bg-white dark:bg-[#0B1022] text-slate-600 dark:text-slate-300 hover:bg-[#EFF6FF] dark:hover:bg-indigo-950/50 transition-colors"
              aria-label="Toggle theme"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#6C4CF1]" />}
            </button>

            {/* Notification Bell Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o)
                  fetchNotifications()
                }}
                className="relative p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-500/25 bg-white dark:bg-[#0B1022] text-slate-600 dark:text-slate-300 hover:bg-orange-50 dark:hover:bg-indigo-950/50 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4 text-[#F97316]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97 }}
                    className="absolute right-0 mt-2 w-80 sm:w-96 rounded-3xl bg-white dark:bg-[#131B31] border border-indigo-100 dark:border-indigo-500/25 shadow-2xl overflow-hidden z-40"
                  >
                    <div className="h-1 w-full bg-gradient-to-r from-[#F97316] via-[#EC4899] to-[#6C4CF1]" />
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-indigo-500/15 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">Notifications</span>
                        {unreadCount > 0 && <Badge tone="orange">{unreadCount} new</Badge>}
                      </div>
                      <div className="flex items-center gap-2">
                        {notifPermission !== 'granted' && (
                          <button
                            type="button"
                            onClick={requestPushPermission}
                            className="text-xs font-semibold text-[#6C4CF1] dark:text-indigo-400 hover:underline"
                          >
                            Enable Push
                          </button>
                        )}
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            Mark all
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-indigo-500/15">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                          You are all caught up! No notifications yet.
                        </div>
                      ) : (
                        notifications.slice(0, 6).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => handleMarkRead(n)}
                            className={`w-full text-left px-4 py-3 hover:bg-[#F1EDFF]/50 dark:hover:bg-indigo-950/40 transition-colors flex items-start gap-2.5 ${
                              !n.is_read ? 'bg-[#F1EDFF]/40 dark:bg-[#6C4CF1]/10' : ''
                            }`}
                          >
                            <span
                              className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                                !n.is_read
                                  ? 'bg-gradient-to-r from-[#F97316] to-[#EC4899]'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {n.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                                {n.message}
                              </p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>

                    <Link
                      to="/notifications"
                      className="block text-center py-2.5 text-xs font-bold text-[#6C4CF1] dark:text-indigo-300 bg-[#F1EDFF]/50 dark:bg-[#0B1022]/60 hover:bg-[#F1EDFF] dark:hover:bg-indigo-950/60 border-t border-slate-100 dark:border-indigo-500/15"
                    >
                      View all notifications & reminders →
                    </Link>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* User Avatar Menu */}
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((o) => !o)}
                className="flex items-center gap-2.5 rounded-xl border border-indigo-100 dark:border-indigo-500/25 bg-white dark:bg-[#0B1022] pl-1.5 pr-2.5 py-1.5 hover:bg-[#F1EDFF]/60 dark:hover:bg-indigo-950/50 transition-colors"
              >
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] text-white text-xs font-bold flex items-center justify-center shadow-sm">
                  {initials || <User className="w-3.5 h-3.5" />}
                </div>
                <div className="hidden md:block text-left leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 max-w-[120px] truncate">
                      {displayName}
                    </span>
                    {user?.role === 'admin' && <Badge tone="purple">Admin</Badge>}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block max-w-[140px] truncate">
                    {profile?.occupation || user?.email}
                  </span>
                </div>
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97 }}
                    className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-[#131B31] border border-indigo-100 dark:border-indigo-500/25 shadow-2xl p-1.5 z-40"
                  >
                    <div className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#F1EDFF] to-[#EFF6FF] dark:from-[#6C4CF1]/20 dark:to-[#3B82F6]/20 mb-1.5">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{displayName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-300 truncate">{user?.email}</p>
                    </div>
                    <Link
                      to="/settings"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F1EDFF]/70 dark:hover:bg-indigo-950/60"
                    >
                      <Settings className="w-4 h-4 text-[#6366F1]" />
                      <span>Profile & Settings</span>
                    </Link>
                    <Link
                      to="/onboarding"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#FDF2F8]/80 dark:hover:bg-pink-950/40"
                    >
                      <Sparkles className="w-4 h-4 text-[#EC4899]" />
                      <span>Re-run Onboarding</span>
                    </Link>
                    {user?.role === 'admin' && (
                      <Link
                        to="/admin"
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-[#6C4CF1] dark:text-[#CBB9FE] hover:bg-[#F1EDFF]/80 dark:hover:bg-[#6C4CF1]/20"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Admin Console</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 mt-1"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-[#131B31]/95 backdrop-blur-md border-t border-indigo-100 dark:border-indigo-500/20 grid grid-cols-5">
          {[
            { to: '/dashboard', label: 'Home', icon: LayoutDashboard, activeCls: 'text-[#6C4CF1] dark:text-[#AC90FC]' },
            { to: '/schedule', label: 'Schedule', icon: CalendarDays, activeCls: 'text-[#3B82F6] dark:text-blue-400' },
            { to: '/habits', label: 'Habits', icon: Flame, activeCls: 'text-[#F59E0B] dark:text-amber-400' },
            { to: '/tasks', label: 'Tasks', icon: CheckSquare, activeCls: 'text-[#10B981] dark:text-emerald-400' },
            { to: '/assistant', label: 'AI Coach', icon: Sparkles, activeCls: 'text-[#EC4899] dark:text-pink-400' },
          ].map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
                    isActive ? item.activeCls : 'text-slate-500 dark:text-slate-400'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>

      <QuickFocusModal
        open={focusModalOpen}
        onClose={() => setFocusModalOpen(false)}
        timerState={timerState}
        setTimerState={setTimerState}
      />
    </div>
  )
}
