import React, { useEffect, useRef } from 'react'
import { Play, Pause, RotateCcw, CheckCircle2, Timer, Coffee, Zap } from 'lucide-react'
import { Modal, Button, Badge } from '../ui'
import { platformApi } from '../../lib/api'
import { useToast } from '../../context/ToastContext'

const PRESETS = [
  {
    key: 'pomodoro',
    label: 'Pomodoro',
    minutes: 25,
    icon: Timer,
    activeCls: 'border-[#6C4CF1] bg-[#F1EDFF] text-[#6C4CF1] dark:bg-[#6C4CF1]/20 dark:text-[#CBB9FE] shadow-sm',
    iconBg: 'bg-gradient-to-br from-[#6C4CF1] to-[#3B82F6] text-white',
  },
  {
    key: 'deep_work',
    label: 'Deep Work',
    minutes: 50,
    icon: Zap,
    activeCls: 'border-[#EC4899] bg-[#FDF2F8] text-[#DB2777] dark:bg-[#EC4899]/20 dark:text-[#F9A8D4] shadow-sm',
    iconBg: 'bg-gradient-to-br from-[#EC4899] to-[#6C4CF1] text-white',
  },
  {
    key: 'break',
    label: 'Short Break',
    minutes: 5,
    icon: Coffee,
    activeCls: 'border-[#10B981] bg-[#ECFDF5] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7] shadow-sm',
    iconBg: 'bg-gradient-to-br from-[#10B981] to-[#14B8A6] text-white',
  },
]

export function QuickFocusModal({ open, onClose, timerState, setTimerState }) {
  const { success, info } = useToast()
  const { mode, secondsLeft, running, title, durationMinutes } = timerState
  const startedAtRef = useRef(timerState.startedAt)

  useEffect(() => {
    startedAtRef.current = timerState.startedAt
  }, [timerState.startedAt])

  const selectPreset = (preset) => {
    setTimerState({
      mode: preset.key,
      durationMinutes: preset.minutes,
      secondsLeft: preset.minutes * 60,
      running: false,
      title: timerState.title || `${preset.label} Session`,
      startedAt: null,
    })
  }

  const toggleRun = () => {
    setTimerState((prev) => ({
      ...prev,
      running: !prev.running,
      startedAt: prev.startedAt || new Date().toISOString(),
    }))
  }

  const resetTimer = () => {
    setTimerState((prev) => ({
      ...prev,
      running: false,
      secondsLeft: prev.durationMinutes * 60,
      startedAt: null,
    }))
  }

  const finishAndSave = async () => {
    const elapsedSeconds = Math.max(60, durationMinutes * 60 - secondsLeft)
    const loggedMinutes = Math.max(1, Math.round(elapsedSeconds / 60))
    try {
      await platformApi.logFocusSession({
        title: title?.trim() || 'Quick Focus Session',
        duration_minutes: loggedMinutes,
        session_type: mode,
        status: secondsLeft === 0 ? 'completed' : 'interrupted',
        started_at: startedAtRef.current || new Date().toISOString(),
        ended_at: new Date().toISOString(),
      })
      success('Focus session logged', `Recorded ${loggedMinutes} min (${mode.replace('_', ' ')}).`)
    } catch {
      info('Focus session ended', `Completed ${loggedMinutes} min locally.`)
    }
    resetTimer()
    onClose()
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const secs = String(secondsLeft % 60).padStart(2, '0')
  const progress = Math.min(
    100,
    Math.max(0, ((durationMinutes * 60 - secondsLeft) / (durationMinutes * 60)) * 100)
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quick Focus Timer"
      description="Stay locked in with distraction-free Pomodoro & Deep Work blocks."
      maxWidth="max-w-md"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-3 gap-2.5">
          {PRESETS.map((preset) => {
            const Icon = preset.icon
            const active = mode === preset.key
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => selectPreset(preset)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-semibold transition-all hover:-translate-y-0.5 ${
                  active
                    ? preset.activeCls
                    : 'border-slate-200 dark:border-indigo-500/20 hover:bg-slate-50 dark:hover:bg-indigo-950/40 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${preset.iconBg}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span>{preset.label}</span>
                <span className="text-[11px] opacity-75">{preset.minutes}m</span>
              </button>
            )
          })}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Session Focus Label
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTimerState((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="e.g., Study algorithms, Ship feature..."
            className="saas-input"
          />
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-[#F1EDFF] via-[#EFF6FF] to-[#FDF2F8] dark:from-[#6C4CF1]/15 dark:via-[#3B82F6]/10 dark:to-[#EC4899]/15 border border-indigo-200/70 dark:border-indigo-500/25 p-6 text-center space-y-3">
          <div className="flex items-center justify-center gap-2">
            <Badge tone={running ? 'emerald' : 'purple'}>
              {running ? 'In Progress' : 'Ready to Focus'}
            </Badge>
          </div>
          <div className="text-5xl font-extrabold tracking-tight font-mono bg-gradient-to-r from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] bg-clip-text text-transparent">
            {mins}:{secs}
          </div>
          <div className="w-full h-2.5 rounded-full bg-white/80 dark:bg-slate-900/80 overflow-hidden p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#6C4CF1] via-[#3B82F6] to-[#10B981] transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button onClick={toggleRun} variant={running ? 'orange' : 'primary'} className="flex-1">
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? 'Pause' : 'Start Focus'}
          </Button>
          <Button variant="secondary" onClick={resetTimer} title="Reset timer">
            <RotateCcw className="w-4 h-4" />
          </Button>
          <Button variant="emerald" onClick={finishAndSave} title="Log & complete session">
            <CheckCircle2 className="w-4 h-4" />
            Log
          </Button>
        </div>
      </div>
    </Modal>
  )
}
