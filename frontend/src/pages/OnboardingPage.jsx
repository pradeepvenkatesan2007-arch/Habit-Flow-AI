import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Sparkles,
  User,
  Clock,
  Target,
  Bell,
  ArrowRight,
  ArrowLeft,
  Check,
  Plus,
  Briefcase,
  GraduationCap,
  Rocket,
  Laptop,
  Building2,
  Compass,
  Sun,
  Moon,
} from 'lucide-react'
import { Button, Input, Textarea, Toggle, ErrorBanner, Badge } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { profileApi, extractApiError } from '../lib/api'

const OCCUPATIONS = [
  {
    value: 'Student',
    label: 'Student',
    icon: GraduationCap,
    desc: 'Classes, study blocks & exams',
    grad: 'from-[#3B82F6] to-[#06B6D4]',
    activeBg: 'border-[#3B82F6] bg-[#EFF6FF] dark:bg-[#3B82F6]/15 ring-2 ring-[#3B82F6]/20',
  },
  {
    value: 'Employee',
    label: 'Employee',
    icon: Briefcase,
    desc: '9–5 work & career growth',
    grad: 'from-[#6C4CF1] to-[#3B82F6]',
    activeBg: 'border-[#6C4CF1] bg-[#F1EDFF] dark:bg-[#6C4CF1]/15 ring-2 ring-[#6C4CF1]/20',
  },
  {
    value: 'Entrepreneur',
    label: 'Entrepreneur',
    icon: Rocket,
    desc: 'High-leverage startup execution',
    grad: 'from-[#EC4899] to-[#6C4CF1]',
    activeBg: 'border-[#EC4899] bg-[#FDF2F8] dark:bg-[#EC4899]/15 ring-2 ring-[#EC4899]/20',
  },
  {
    value: 'Freelancer',
    label: 'Freelancer',
    icon: Laptop,
    desc: 'Flexible client & deep work',
    grad: 'from-[#10B981] to-[#14B8A6]',
    activeBg: 'border-[#10B981] bg-[#ECFDF5] dark:bg-[#10B981]/15 ring-2 ring-[#10B981]/20',
  },
  {
    value: 'Business Owner',
    label: 'Business Owner',
    icon: Building2,
    desc: 'Operations & leadership balance',
    grad: 'from-[#F59E0B] to-[#F97316]',
    activeBg: 'border-[#F59E0B] bg-amber-50 dark:bg-amber-500/15 ring-2 ring-amber-500/20',
  },
  {
    value: 'Other',
    label: 'Other',
    icon: Compass,
    desc: 'Custom personal routine',
    grad: 'from-[#6366F1] to-[#EC4899]',
    activeBg: 'border-[#6366F1] bg-indigo-50 dark:bg-indigo-500/15 ring-2 ring-indigo-500/20',
  },
]

const SUGGESTED_INTERESTS = [
  'Fitness & Gym',
  'Reading',
  'Coding & Tech',
  'Mindfulness & Meditation',
  'Career Growth',
  'Personal Finance',
  'Writing & Journaling',
  'Language Learning',
  'Nutrition & Cooking',
  'Design & Creativity',
  'Yoga & Mobility',
  'Deep Work',
]

const STEPS = [
  { id: 1, title: 'About You', icon: User, grad: 'from-[#6C4CF1] to-[#3B82F6]', tone: 'purple' },
  { id: 2, title: 'Daily Rhythm', icon: Clock, grad: 'from-[#3B82F6] to-[#06B6D4]', tone: 'blue' },
  { id: 3, title: 'Goals & Interests', icon: Target, grad: 'from-[#EC4899] to-[#6C4CF1]', tone: 'pink' },
  { id: 4, title: 'Smart Reminders', icon: Bell, grad: 'from-[#F59E0B] to-[#EC4899]', tone: 'orange' },
]

export function OnboardingPage() {
  const { user, profile, preferences, refreshMe, updateLocalState } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { success } = useToast()
  const navigate = useNavigate()

  const [step, setStep] = useState(1)
  const [customTag, setCustomTag] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [generatingStage, setGeneratingStage] = useState(0)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    full_name: profile?.full_name || user?.full_name || '',
    age: profile?.age ?? '',
    occupation: profile?.occupation || 'Employee',
    wake_up_time: profile?.wake_up_time || '06:30',
    sleep_time: profile?.sleep_time || '22:30',
    work_start_time: profile?.work_start_time || '09:00',
    work_end_time: profile?.work_end_time || '17:00',
    daily_free_time_minutes: profile?.daily_free_time_minutes ?? 120,
    interests: Array.isArray(profile?.interests) ? profile.interests : ['Deep Work', 'Fitness & Gym', 'Reading'],
    fitness_goals: profile?.fitness_goals || '',
    learning_goals: profile?.learning_goals || '',
    short_term_goals: profile?.short_term_goals || '',
    long_term_goals: profile?.long_term_goals || '',
    morning_summary_time: preferences?.morning_summary_time || '07:00',
    evening_summary_time: preferences?.evening_summary_time || '20:30',
    water_reminder_interval_min: preferences?.water_reminder_interval_min ?? 90,
    browser_notifications: preferences?.browser_notifications ?? true,
    email_notifications: preferences?.email_notifications ?? false,
  })

  useEffect(() => {
    if (profile) {
      setForm((prev) => ({
        ...prev,
        full_name: prev.full_name || profile.full_name || '',
        age: prev.age || profile.age || '',
        occupation: profile.occupation || prev.occupation,
        wake_up_time: profile.wake_up_time || prev.wake_up_time,
        sleep_time: profile.sleep_time || prev.sleep_time,
        work_start_time: profile.work_start_time || prev.work_start_time,
        work_end_time: profile.work_end_time || prev.work_end_time,
        daily_free_time_minutes: profile.daily_free_time_minutes ?? prev.daily_free_time_minutes,
      }))
    }
  }, [profile])

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setError('')
  }

  const toggleInterest = (tag) => {
    setForm((prev) => {
      const exists = prev.interests.includes(tag)
      return {
        ...prev,
        interests: exists ? prev.interests.filter((t) => t !== tag) : [...prev.interests, tag],
      }
    })
  }

  const addCustomTag = (e) => {
    e?.preventDefault()
    const trimmed = customTag.trim()
    if (!trimmed) return
    if (!form.interests.includes(trimmed)) {
      setForm((prev) => ({ ...prev, interests: [...prev.interests, trimmed] }))
    }
    setCustomTag('')
  }

  const validateStep = () => {
    if (step === 1) {
      if (!form.full_name.trim()) {
        setError('Please enter your full name so we can personalize your experience.')
        return false
      }
      if (form.age !== '' && (Number(form.age) < 10 || Number(form.age) > 120)) {
        setError('Age should be between 10 and 120 (or leave blank).')
        return false
      }
    }
    if (step === 2) {
      if (!form.wake_up_time || !form.sleep_time || !form.work_start_time || !form.work_end_time) {
        setError('Please set your wake-up, sleep, and work/college times.')
        return false
      }
      if (Number(form.daily_free_time_minutes) < 15) {
        setError('Please allocate at least 15 minutes of daily free time.')
        return false
      }
    }
    return true
  }

  const nextStep = () => {
    if (!validateStep()) return
    setStep((s) => Math.min(4, s + 1))
  }

  const prevStep = () => {
    setError('')
    setStep((s) => Math.max(1, s - 1))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validateStep()) return

    setError('')
    setSubmitting(true)
    setGeneratingStage(1)

    const stageTimer1 = setTimeout(() => setGeneratingStage(2), 750)
    const stageTimer2 = setTimeout(() => setGeneratingStage(3), 1500)

    try {
      const payload = {
        full_name: form.full_name.trim(),
        age: form.age === '' ? null : Number(form.age),
        occupation: form.occupation,
        wake_up_time: form.wake_up_time,
        sleep_time: form.sleep_time,
        work_start_time: form.work_start_time,
        work_end_time: form.work_end_time,
        daily_free_time_minutes: Number(form.daily_free_time_minutes),
        interests: form.interests,
        fitness_goals: form.fitness_goals.trim() || null,
        learning_goals: form.learning_goals.trim() || null,
        short_term_goals: form.short_term_goals.trim() || null,
        long_term_goals: form.long_term_goals.trim() || null,
        preferred_reminder_times: {
          morning_summary: form.morning_summary_time,
          evening_summary: form.evening_summary_time,
          water_interval_min: Number(form.water_reminder_interval_min),
        },
        morning_summary_time: form.morning_summary_time,
        evening_summary_time: form.evening_summary_time,
        water_reminder_interval_min: Number(form.water_reminder_interval_min),
        browser_notifications: Boolean(form.browser_notifications),
        email_notifications: Boolean(form.email_notifications),
      }

      const res = await profileApi.submitOnboarding(payload)
      updateLocalState({
        user: { onboarding_completed: true },
        profile: res?.profile,
        preferences: res?.preferences,
      })
      await refreshMe()
      success('Your AI schedule is ready!', 'Starter habits, reminders, and today’s plan have been created.')
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(extractApiError(err, 'Could not save onboarding profile. Please try again.'))
      setSubmitting(false)
      setGeneratingStage(0)
    } finally {
      clearTimeout(stageTimer1)
      clearTimeout(stageTimer2)
    }
  }

  if (submitting) {
    const stages = [
      'Analyzing your wake, work & free-time windows...',
      'Designing starter habits aligned with your goals...',
      'Generating your personalized AI schedule for today...',
    ]
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F8FC] dark:bg-[#0B1022] p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-3xl bg-white dark:bg-[#131B31] border border-indigo-100 dark:border-indigo-500/25 shadow-2xl max-w-md w-full overflow-hidden"
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-[#6C4CF1] via-[#3B82F6] to-[#EC4899]" />
          <div className="p-8 text-center space-y-6">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] flex items-center justify-center text-white shadow-glow-purple">
              <Sparkles className="w-8 h-8 animate-pulse" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Crafting Your HabitFlow OS
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {stages[Math.min(generatingStage - 1, stages.length - 1)] || stages[0]}
              </p>
            </div>
            <div className="space-y-2.5 text-left">
              {stages.map((label, idx) => {
                const done = generatingStage > idx + 1
                const active = generatingStage === idx + 1
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-xs font-semibold border transition-all ${
                      done
                        ? 'surface-pastel-green text-[#059669] dark:text-emerald-300'
                        : active
                        ? 'surface-pastel-purple text-[#6C4CF1] dark:text-[#CBB9FE]'
                        : 'border-slate-200/70 dark:border-indigo-500/15 text-slate-400'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        done
                          ? 'bg-gradient-to-r from-[#10B981] to-[#14B8A6] text-white'
                          : active
                          ? 'bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6] text-white animate-pulse'
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    >
                      {done ? <Check className="w-3 h-3" /> : idx + 1}
                    </div>
                    <span>{label}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </motion.div>
      </div>
    )
  }

  const currentStepMeta = STEPS[step - 1]

  return (
    <div className="min-h-screen bg-[#F7F8FC] dark:bg-[#0B1022] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Header */}
      <header className="h-16 border-b border-indigo-100/80 dark:border-indigo-500/20 bg-white/85 dark:bg-[#131B31]/85 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] flex items-center justify-center text-white shadow-glow-purple">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <span className="font-extrabold text-base">HabitFlow AI</span>
            <span className="hidden sm:inline text-xs font-semibold text-[#6C4CF1] dark:text-indigo-300 ml-2">
              Personalization Wizard
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Badge tone={currentStepMeta.tone}>Step {step} of 4</Badge>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-indigo-100 dark:border-indigo-500/25 bg-white dark:bg-[#0B1022] text-slate-600 dark:text-slate-300"
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#6C4CF1]" />}
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-2xl space-y-6">
          {/* Stepper */}
          <div className="grid grid-cols-4 gap-2.5">
            {STEPS.map((s) => {
              const Icon = s.icon
              const isDone = step > s.id
              const isCurrent = step === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => s.id < step && setStep(s.id)}
                  className={`flex items-center gap-2.5 rounded-2xl p-2.5 border text-left transition-all ${
                    isCurrent
                      ? `bg-gradient-to-r ${s.grad} text-white border-transparent shadow-md`
                      : isDone
                      ? 'surface-pastel-green text-[#059669] dark:text-emerald-300 cursor-pointer'
                      : 'border-indigo-100/80 dark:border-indigo-500/20 bg-white/80 dark:bg-[#131B31]/60 text-slate-400 cursor-default'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                      isCurrent
                        ? 'bg-white/20 text-white'
                        : isDone
                        ? 'bg-gradient-to-r from-[#10B981] to-[#14B8A6] text-white'
                        : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    {isDone ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  </div>
                  <span className="hidden sm:inline text-xs font-bold truncate">{s.title}</span>
                </button>
              )
            })}
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-3xl bg-white dark:bg-[#131B31] border border-indigo-100 dark:border-indigo-500/25 shadow-glass dark:shadow-glass-dark overflow-hidden"
          >
            <div className={`h-1.5 w-full bg-gradient-to-r ${currentStepMeta.grad}`} />
            <div className="p-6 sm:p-8 space-y-6">
              {error && <ErrorBanner message={error} />}

              <AnimatePresence mode="wait">
                {step === 1 && (
                  <motion.div
                    key="step1"
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -14 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-5"
                  >
                    <div>
                      <h2 className="text-xl font-extrabold">Tell us about yourself</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        HabitFlow AI adapts your daily routines to your real lifestyle and role.
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <Input
                          label="Full Name"
                          placeholder="Alex Rivera"
                          value={form.full_name}
                          onChange={(e) => updateField('full_name', e.target.value)}
                          required
                        />
                      </div>
                      <Input
                        label="Age (Optional)"
                        type="number"
                        min={10}
                        max={120}
                        placeholder="e.g., 24"
                        value={form.age}
                        onChange={(e) => updateField('age', e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Primary Occupation
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {OCCUPATIONS.map((occ) => {
                          const Icon = occ.icon
                          const active = form.occupation === occ.value
                          return (
                            <button
                              key={occ.value}
                              type="button"
                              onClick={() => updateField('occupation', occ.value)}
                              className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all hover:-translate-y-0.5 ${
                                active
                                  ? occ.activeBg
                                  : 'border-slate-200 dark:border-indigo-500/20 hover:border-indigo-300 dark:hover:border-indigo-500/40'
                              }`}
                            >
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                  active
                                    ? `bg-gradient-to-br ${occ.grad} text-white shadow-sm`
                                    : 'bg-[#F1EDFF] dark:bg-indigo-950/60 text-[#6C4CF1] dark:text-indigo-300'
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="text-sm font-bold">{occ.label}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{occ.desc}</p>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step2"
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -14 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-5"
                  >
                    <div>
                      <h2 className="text-xl font-extrabold">Your Daily Rhythm</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        We schedule habits only inside your real open windows—never overlapping work or sleep.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4 rounded-2xl surface-pastel-blue p-4">
                      <Input
                        label="Wake-up Time"
                        type="time"
                        value={form.wake_up_time}
                        onChange={(e) => updateField('wake_up_time', e.target.value)}
                        required
                      />
                      <Input
                        label="Sleeping Time"
                        type="time"
                        value={form.sleep_time}
                        onChange={(e) => updateField('sleep_time', e.target.value)}
                        required
                      />
                      <Input
                        label="Work / College Start"
                        type="time"
                        value={form.work_start_time}
                        onChange={(e) => updateField('work_start_time', e.target.value)}
                        required
                      />
                      <Input
                        label="Work / College End"
                        type="time"
                        value={form.work_end_time}
                        onChange={(e) => updateField('work_end_time', e.target.value)}
                        required
                      />
                    </div>

                    <div className="space-y-2.5">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Daily Available Free Time for Habits & Growth
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { label: '30 min', val: 30 },
                          { label: '1 hour', val: 60 },
                          { label: '1.5 hours', val: 90 },
                          { label: '2 hours', val: 120 },
                          { label: '3 hours', val: 180 },
                        ].map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => updateField('daily_free_time_minutes', opt.val)}
                            className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition-all ${
                              Number(form.daily_free_time_minutes) === opt.val
                                ? 'border-transparent bg-gradient-to-r from-[#3B82F6] to-[#06B6D4] text-white shadow-glow-cyan'
                                : 'border-slate-200 dark:border-indigo-500/25 hover:bg-[#EFF6FF] dark:hover:bg-indigo-950/50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <Input
                        type="number"
                        min={15}
                        max={600}
                        value={form.daily_free_time_minutes}
                        onChange={(e) => updateField('daily_free_time_minutes', e.target.value)}
                        hint={`Selected: ${form.daily_free_time_minutes} minutes (${(
                          Number(form.daily_free_time_minutes || 0) / 60
                        ).toFixed(1)} hrs/day)`}
                      />
                    </div>
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="step3"
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -14 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-5"
                  >
                    <div>
                      <h2 className="text-xl font-extrabold">Interests & Life Goals</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Select areas you care about so our AI generates meaningful starter habits.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Personal Interests
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {Array.from(new Set([...SUGGESTED_INTERESTS, ...form.interests])).map((tag) => {
                          const selected = form.interests.includes(tag)
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleInterest(tag)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold border transition-all ${
                                selected
                                  ? 'border-transparent bg-gradient-to-r from-[#EC4899] to-[#6C4CF1] text-white shadow-sm'
                                  : 'border-slate-200 dark:border-indigo-500/25 bg-white dark:bg-[#0B1022] text-slate-600 dark:text-slate-300 hover:border-[#EC4899]/50'
                              }`}
                            >
                              {selected && <Check className="w-3 h-3" />}
                              <span>{tag}</span>
                            </button>
                          )
                        })}
                      </div>

                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={customTag}
                          onChange={(e) => setCustomTag(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && addCustomTag(e)}
                          placeholder="Add custom interest (e.g., Guitar, Chess)"
                          className="saas-input flex-1"
                        />
                        <Button type="button" variant="secondary" onClick={addCustomTag}>
                          <Plus className="w-4 h-4" />
                          Add
                        </Button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <Input
                        label="Health & Fitness Goals (Optional)"
                        placeholder="e.g., Run 5k, 10k steps daily, sleep 8h"
                        value={form.fitness_goals}
                        onChange={(e) => updateField('fitness_goals', e.target.value)}
                      />
                      <Input
                        label="Learning Goals"
                        placeholder="e.g., Master Python, read 12 books/year"
                        value={form.learning_goals}
                        onChange={(e) => updateField('learning_goals', e.target.value)}
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <Textarea
                        label="Short-Term Objectives (Next 30-90 days)"
                        rows={2}
                        placeholder="e.g., Build consistent morning routine, finish side project"
                        value={form.short_term_goals}
                        onChange={(e) => updateField('short_term_goals', e.target.value)}
                      />
                      <Textarea
                        label="Long-Term Objectives (1+ year)"
                        rows={2}
                        placeholder="e.g., Senior engineer promotion, run a half-marathon"
                        value={form.long_term_goals}
                        onChange={(e) => updateField('long_term_goals', e.target.value)}
                      />
                    </div>
                  </motion.div>
                )}

                {step === 4 && (
                  <motion.div
                    key="step4"
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -14 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-5"
                  >
                    <div>
                      <h2 className="text-xl font-extrabold">Smart Reminder Preferences</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Fine-tune when HabitFlow nudges you with daily summaries and hydration breaks.
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-4">
                      <Input
                        label="Morning Summary"
                        type="time"
                        value={form.morning_summary_time}
                        onChange={(e) => updateField('morning_summary_time', e.target.value)}
                      />
                      <Input
                        label="Evening Wrap-up"
                        type="time"
                        value={form.evening_summary_time}
                        onChange={(e) => updateField('evening_summary_time', e.target.value)}
                      />
                      <Input
                        label="Water Reminder (min)"
                        type="number"
                        min={30}
                        max={360}
                        step={15}
                        value={form.water_reminder_interval_min}
                        onChange={(e) => updateField('water_reminder_interval_min', e.target.value)}
                      />
                    </div>

                    <div className="rounded-2xl surface-pastel-pink p-4 space-y-4">
                      <Toggle
                        checked={form.browser_notifications}
                        onChange={(val) => updateField('browser_notifications', val)}
                        label="Browser Push Notifications"
                        description="Receive live desktop/mobile nudges for upcoming habits and focus blocks."
                      />
                      <div className="border-t border-pink-200/70 dark:border-pink-500/20" />
                      <Toggle
                        checked={form.email_notifications}
                        onChange={(val) => updateField('email_notifications', val)}
                        label="Email Digest & Reminders"
                        description="Get morning schedule briefings and weekly progress summaries via email."
                      />
                    </div>

                    <div className="rounded-2xl surface-pastel-purple p-4 text-xs text-[#4B2BC9] dark:text-[#CBB9FE] flex items-start gap-3">
                      <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#6C4CF1]" />
                      <div>
                        <p className="font-bold">Ready to generate your personalized routine!</p>
                        <p className="mt-0.5 opacity-90">
                          Submitting saves your profile, creates starter habits around{' '}
                          {form.interests.slice(0, 3).join(', ') || 'your goals'}, and generates today’s
                          schedule between {form.wake_up_time} and {form.sleep_time}.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-indigo-500/15">
                {step > 1 ? (
                  <Button type="button" variant="secondary" onClick={prevStep}>
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </Button>
                ) : (
                  <div />
                )}

                {step < 4 ? (
                  <Button type="button" onClick={nextStep}>
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button type="submit" loading={submitting} variant="pink">
                    <Sparkles className="w-4 h-4" />
                    Generate My AI Schedule
                  </Button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
