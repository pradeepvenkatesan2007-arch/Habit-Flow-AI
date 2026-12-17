import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  User,
  Sliders,
  Bell,
  Bug,
  Save,
  Sun,
  Moon,
  Palmtree,
  Plus,
  X,
  Send,
  Sparkles,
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
  ErrorBanner,
  SuccessBanner,
  LoadingSpinner,
} from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { profileApi, platformApi, extractApiError } from '../lib/api'

const OCCUPATIONS = ['Student', 'Employee', 'Entrepreneur', 'Freelancer', 'Business Owner', 'Other']

export function SettingsPage() {
  const { user, profile, preferences, refreshMe, updateLocalState } = useAuth()
  const { theme, setTheme } = useTheme()
  const { success, error: toastError } = useToast()

  const [activeTab, setActiveTab] = useState('profile')
  const [loading, setLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [submittingIssue, setSubmittingIssue] = useState(false)

  const [error, setError] = useState('')
  const [issueSuccess, setIssueSuccess] = useState('')
  const [newInterest, setNewInterest] = useState('')

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    age: '',
    occupation: 'Employee',
    wake_up_time: '06:30',
    sleep_time: '22:30',
    work_start_time: '09:00',
    work_end_time: '17:00',
    daily_free_time_minutes: 120,
    interests: [],
    fitness_goals: '',
    learning_goals: '',
    short_term_goals: '',
    long_term_goals: '',
  })

  const [prefsForm, setPrefsForm] = useState({
    theme: theme || 'light',
    browser_notifications: true,
    email_notifications: false,
    morning_summary_time: '07:00',
    evening_summary_time: '20:30',
    water_reminder_interval_min: 90,
    weekend_wake_time: '08:00',
    weekend_sleep_time: '23:30',
    vacation_mode: false,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  })

  const [issueForm, setIssueForm] = useState({
    title: '',
    category: 'bug',
    severity: 'medium',
    description: '',
  })

  useEffect(() => {
    let mounted = true
    async function load() {
      setLoading(true)
      try {
        const [profData, prefData] = await Promise.all([
          profileApi.getProfile().catch(() => profile),
          profileApi.getPreferences().catch(() => preferences),
        ])
        if (!mounted) return
        if (profData) {
          let parsedInterests = profData.interests || []
          if (!Array.isArray(parsedInterests) && typeof profData.interests_json === 'string') {
            try {
              parsedInterests = JSON.parse(profData.interests_json)
            } catch {
              parsedInterests = []
            }
          }
          setProfileForm({
            full_name: profData.full_name || '',
            age: profData.age ?? '',
            occupation: profData.occupation || 'Employee',
            wake_up_time: profData.wake_up_time || '06:30',
            sleep_time: profData.sleep_time || '22:30',
            work_start_time: profData.work_start_time || '09:00',
            work_end_time: profData.work_end_time || '17:00',
            daily_free_time_minutes: profData.daily_free_time_minutes ?? 120,
            interests: Array.isArray(parsedInterests) ? parsedInterests : [],
            fitness_goals: profData.fitness_goals || '',
            learning_goals: profData.learning_goals || '',
            short_term_goals: profData.short_term_goals || '',
            long_term_goals: profData.long_term_goals || '',
          })
        }
        if (prefData) {
          setPrefsForm({
            theme: prefData.theme || theme || 'light',
            browser_notifications: prefData.browser_notifications ?? true,
            email_notifications: prefData.email_notifications ?? false,
            morning_summary_time: prefData.morning_summary_time || '07:00',
            evening_summary_time: prefData.evening_summary_time || '20:30',
            water_reminder_interval_min: prefData.water_reminder_interval_min ?? 90,
            weekend_wake_time: prefData.weekend_wake_time || '08:00',
            weekend_sleep_time: prefData.weekend_sleep_time || '23:30',
            vacation_mode: Boolean(prefData.vacation_mode),
            timezone: prefData.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          })
        }
      } catch (err) {
        if (mounted) setError(extractApiError(err))
      } finally {
        if (mounted) setLoading(false)
      }
    }
    load()
    return () => {
      mounted = false
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    setError('')
    setSavingProfile(true)
    try {
      const payload = {
        ...profileForm,
        age: profileForm.age === '' ? null : Number(profileForm.age),
        daily_free_time_minutes: Number(profileForm.daily_free_time_minutes),
        interests_json: JSON.stringify(profileForm.interests),
      }
      const updated = await profileApi.updateProfile(payload)
      updateLocalState({ profile: updated })
      await refreshMe()
      success('Profile saved', 'Your personal details and schedule windows were updated.')
    } catch (err) {
      const msg = extractApiError(err, 'Failed to update profile.')
      setError(msg)
      toastError('Save failed', msg)
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSavePreferences = async (e) => {
    e.preventDefault()
    setError('')
    setSavingPrefs(true)
    try {
      const payload = {
        ...prefsForm,
        water_reminder_interval_min: Number(prefsForm.water_reminder_interval_min),
      }
      const updated = await profileApi.updatePreferences(payload)
      setTheme(prefsForm.theme, false)
      updateLocalState({ preferences: updated })
      success('Preferences saved', 'Theme, weekend routine, and notification settings updated.')
    } catch (err) {
      const msg = extractApiError(err, 'Failed to update preferences.')
      setError(msg)
      toastError('Save failed', msg)
    } finally {
      setSavingPrefs(false)
    }
  }

  const handleSubmitIssue = async (e) => {
    e.preventDefault()
    setError('')
    setIssueSuccess('')
    setSubmittingIssue(true)
    try {
      await platformApi.reportIssue({
        title: issueForm.title.trim(),
        category: issueForm.category,
        severity: issueForm.severity,
        description: issueForm.description.trim(),
      })
      setIssueSuccess('Thank you! Your report has been sent to the HabitFlow admin team.')
      setIssueForm({ title: '', category: 'bug', severity: 'medium', description: '' })
      success('Issue reported', 'Our team will review your feedback shortly.')
    } catch (err) {
      setError(extractApiError(err, 'Could not submit issue report.'))
    } finally {
      setSubmittingIssue(false)
    }
  }

  const addInterest = () => {
    const val = newInterest.trim()
    if (!val) return
    if (!profileForm.interests.includes(val)) {
      setProfileForm((p) => ({ ...p, interests: [...p.interests, val] }))
    }
    setNewInterest('')
  }

  if (loading) {
    return <LoadingSpinner label="Loading your settings..." />
  }

  const tabs = [
    {
      id: 'profile',
      label: 'Profile & Goals',
      icon: User,
      activeCls: 'bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6] text-white shadow-glow-purple border-transparent',
    },
    {
      id: 'preferences',
      label: 'Schedule & Theme',
      icon: Sliders,
      activeCls: 'bg-gradient-to-r from-[#3B82F6] to-[#06B6D4] text-white shadow-glow-blue border-transparent',
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      activeCls: 'bg-gradient-to-r from-[#F97316] to-[#EC4899] text-white shadow-glow-orange border-transparent',
    },
    {
      id: 'support',
      label: 'Report an Issue',
      icon: Bug,
      activeCls: 'bg-gradient-to-r from-[#F43F5E] to-[#EC4899] text-white shadow-glow-pink border-transparent',
    },
  ]

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Gradient Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#6366F1] via-[#6C4CF1] to-[#3B82F6] p-6 sm:p-7 text-white shadow-glow-purple flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-bold">
              {user?.role === 'admin' ? 'Admin Account' : 'Personal Workspace'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Settings & Preferences</h1>
          <p className="text-sm text-indigo-100 mt-0.5">
            Customize your profile, weekday/weekend routines, theme, and smart reminders.
          </p>
        </div>
        <Link
          to="/onboarding"
          className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-sm transition-all self-start sm:self-auto"
        >
          <Sparkles className="w-4 h-4 text-amber-300" />
          Re-run Onboarding Wizard
        </Link>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold border transition-all ${
                active
                  ? tab.activeCls
                  : 'bg-white dark:bg-[#131B31] border-indigo-100 dark:border-indigo-500/20 text-slate-600 dark:text-slate-300 hover:bg-[#F1EDFF]/60 dark:hover:bg-indigo-950/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="space-y-6">
          <Card accent="purple">
            <CardHeader>
              <div>
                <CardTitle>Personal Identity & Role</CardTitle>
                <CardDescription>Used by your AI coach and schedule generator.</CardDescription>
              </div>
              <Badge tone="purple">{profileForm.occupation}</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-4">
                <Input
                  label="Full Name"
                  value={profileForm.full_name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, full_name: e.target.value }))}
                  required
                />
                <Input
                  label="Age"
                  type="number"
                  min={10}
                  max={120}
                  value={profileForm.age}
                  onChange={(e) => setProfileForm((p) => ({ ...p, age: e.target.value }))}
                />
                <Select
                  label="Occupation"
                  value={profileForm.occupation}
                  onChange={(e) => setProfileForm((p) => ({ ...p, occupation: e.target.value }))}
                >
                  {OCCUPATIONS.map((occ) => (
                    <option key={occ} value={occ}>
                      {occ}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 rounded-2xl surface-pastel-blue p-4">
                <Input
                  label="Wake Time"
                  type="time"
                  value={profileForm.wake_up_time}
                  onChange={(e) => setProfileForm((p) => ({ ...p, wake_up_time: e.target.value }))}
                />
                <Input
                  label="Sleep Time"
                  type="time"
                  value={profileForm.sleep_time}
                  onChange={(e) => setProfileForm((p) => ({ ...p, sleep_time: e.target.value }))}
                />
                <Input
                  label="Work Start"
                  type="time"
                  value={profileForm.work_start_time}
                  onChange={(e) => setProfileForm((p) => ({ ...p, work_start_time: e.target.value }))}
                />
                <Input
                  label="Work End"
                  type="time"
                  value={profileForm.work_end_time}
                  onChange={(e) => setProfileForm((p) => ({ ...p, work_end_time: e.target.value }))}
                />
                <Input
                  label="Free Time (min)"
                  type="number"
                  min={15}
                  max={600}
                  value={profileForm.daily_free_time_minutes}
                  onChange={(e) => setProfileForm((p) => ({ ...p, daily_free_time_minutes: e.target.value }))}
                />
              </div>

              <div className="space-y-2 pt-2">
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Interests
                </label>
                <div className="flex flex-wrap gap-2">
                  {profileForm.interests.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#6C4CF1]/10 to-[#EC4899]/10 border border-[#6C4CF1]/25 px-3 py-1 text-xs font-bold text-[#6C4CF1] dark:text-[#CBB9FE]"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() =>
                          setProfileForm((p) => ({
                            ...p,
                            interests: p.interests.filter((t) => t !== tag),
                          }))
                        }
                        className="hover:text-rose-500"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 max-w-md pt-1">
                  <input
                    type="text"
                    value={newInterest}
                    onChange={(e) => setNewInterest(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addInterest())}
                    placeholder="Add interest..."
                    className="saas-input"
                  />
                  <Button type="button" variant="secondary" onClick={addInterest}>
                    <Plus className="w-4 h-4" />
                    Add
                  </Button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-2">
                <Input
                  label="Health & Fitness Goals"
                  value={profileForm.fitness_goals}
                  onChange={(e) => setProfileForm((p) => ({ ...p, fitness_goals: e.target.value }))}
                />
                <Input
                  label="Learning Goals"
                  value={profileForm.learning_goals}
                  onChange={(e) => setProfileForm((p) => ({ ...p, learning_goals: e.target.value }))}
                />
                <Textarea
                  label="Short-Term Goals"
                  value={profileForm.short_term_goals}
                  onChange={(e) => setProfileForm((p) => ({ ...p, short_term_goals: e.target.value }))}
                />
                <Textarea
                  label="Long-Term Goals"
                  value={profileForm.long_term_goals}
                  onChange={(e) => setProfileForm((p) => ({ ...p, long_term_goals: e.target.value }))}
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" loading={savingProfile}>
                  <Save className="w-4 h-4" />
                  Save Profile
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {activeTab === 'preferences' && (
        <form onSubmit={handleSavePreferences} className="space-y-6">
          <Card accent="blue">
            <CardHeader>
              <div>
                <CardTitle>Appearance & Weekend Mode</CardTitle>
                <CardDescription>
                  Adjust theme, weekend sleep windows, and vacation mode.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Color Theme
                </label>
                <div className="grid grid-cols-2 gap-3 max-w-md">
                  {[
                    { value: 'light', label: 'Light Mode', icon: Sun, activeCls: 'border-[#F59E0B] bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
                    { value: 'dark', label: 'Dark Mode', icon: Moon, activeCls: 'border-[#6C4CF1] bg-[#F1EDFF] text-[#6C4CF1] dark:bg-[#6C4CF1]/20 dark:text-[#CBB9FE]' },
                  ].map((opt) => {
                    const Icon = opt.icon
                    const active = prefsForm.theme === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setPrefsForm((p) => ({ ...p, theme: opt.value }))
                          setTheme(opt.value, false)
                        }}
                        className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-sm font-bold transition-all ${
                          active
                            ? opt.activeCls
                            : 'border-slate-200 dark:border-indigo-500/20 hover:bg-slate-50 dark:hover:bg-indigo-950/40'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{opt.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4 rounded-2xl surface-pastel-purple p-4">
                <Input
                  label="Weekend Wake Time"
                  type="time"
                  value={prefsForm.weekend_wake_time}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, weekend_wake_time: e.target.value }))}
                />
                <Input
                  label="Weekend Sleep Time"
                  type="time"
                  value={prefsForm.weekend_sleep_time}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, weekend_sleep_time: e.target.value }))}
                />
                <Input
                  label="Timezone"
                  value={prefsForm.timezone}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, timezone: e.target.value }))}
                />
              </div>

              <div className="rounded-2xl border border-amber-200/80 dark:border-amber-500/30 bg-gradient-to-r from-amber-50 to-orange-50/70 dark:from-amber-500/15 dark:to-orange-500/10 p-4">
                <div className="flex items-start gap-3">
                  <Palmtree className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <Toggle
                      checked={prefsForm.vacation_mode}
                      onChange={(val) => setPrefsForm((p) => ({ ...p, vacation_mode: val }))}
                      label="Vacation Mode"
                      description="Switches AI schedule generation to light recovery routines and protects streaks while away."
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" loading={savingPrefs} variant="cyan">
                  <Save className="w-4 h-4" />
                  Save Preferences
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {activeTab === 'notifications' && (
        <form onSubmit={handleSavePreferences} className="space-y-6">
          <Card accent="orange">
            <CardHeader>
              <div>
                <CardTitle>Notification & Reminder Defaults</CardTitle>
                <CardDescription>
                  Manage delivery channels and daily summary times. For custom reminders, visit{' '}
                  <Link
                    to="/notifications"
                    className="text-[#6C4CF1] dark:text-indigo-400 font-bold hover:underline"
                  >
                    Notifications & Reminders
                  </Link>
                  .
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-2xl surface-pastel-pink p-4 space-y-4">
                <Toggle
                  checked={prefsForm.browser_notifications}
                  onChange={(val) => setPrefsForm((p) => ({ ...p, browser_notifications: val }))}
                  label="Browser Push Notifications"
                  description="Trigger desktop alerts for due reminders and focus timer completions."
                />
                <div className="border-t border-pink-200/70 dark:border-pink-500/20" />
                <Toggle
                  checked={prefsForm.email_notifications}
                  onChange={(val) => setPrefsForm((p) => ({ ...p, email_notifications: val }))}
                  label="Email Notifications"
                  description="Receive daily briefings and weekly productivity reports via email."
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <Input
                  label="Morning Summary Time"
                  type="time"
                  value={prefsForm.morning_summary_time}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, morning_summary_time: e.target.value }))}
                />
                <Input
                  label="Evening Summary Time"
                  type="time"
                  value={prefsForm.evening_summary_time}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, evening_summary_time: e.target.value }))}
                />
                <Input
                  label="Water Reminder Interval (min)"
                  type="number"
                  min={30}
                  max={360}
                  step={15}
                  value={prefsForm.water_reminder_interval_min}
                  onChange={(e) =>
                    setPrefsForm((p) => ({ ...p, water_reminder_interval_min: e.target.value }))
                  }
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <Link to="/notifications" className="btn-secondary text-xs">
                  Manage Custom Reminders →
                </Link>
                <Button type="submit" loading={savingPrefs} variant="orange">
                  <Save className="w-4 h-4" />
                  Save Notification Settings
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {activeTab === 'support' && (
        <form onSubmit={handleSubmitIssue}>
          <Card accent="rose">
            <CardHeader>
              <div>
                <CardTitle>Report an Issue or Feedback</CardTitle>
                <CardDescription>
                  Spot a bug or want a new feature? Send a report directly to the platform admins.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {issueSuccess && <SuccessBanner message={issueSuccess} />}

              <Input
                label="Issue Title"
                placeholder="e.g., Schedule overlap warning didn't show on mobile"
                value={issueForm.title}
                onChange={(e) => setIssueForm((f) => ({ ...f, title: e.target.value }))}
                required
              />

              <div className="grid sm:grid-cols-2 gap-4">
                <Select
                  label="Category"
                  value={issueForm.category}
                  onChange={(e) => setIssueForm((f) => ({ ...f, category: e.target.value }))}
                >
                  <option value="bug">Bug Report</option>
                  <option value="feature">Feature Request</option>
                  <option value="ai_quality">AI Schedule / Coach Quality</option>
                  <option value="account">Account & Sync</option>
                  <option value="other">Other</option>
                </Select>
                <Select
                  label="Severity"
                  value={issueForm.severity}
                  onChange={(e) => setIssueForm((f) => ({ ...f, severity: e.target.value }))}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </Select>
              </div>

              <Textarea
                label="Description"
                rows={4}
                placeholder="Describe what happened and how we can reproduce or improve it..."
                value={issueForm.description}
                onChange={(e) => setIssueForm((f) => ({ ...f, description: e.target.value }))}
                required
              />

              <div className="flex justify-end">
                <Button type="submit" loading={submittingIssue} variant="pink">
                  <Send className="w-4 h-4" />
                  Submit Report
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}
    </div>
  )
}
