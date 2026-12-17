import React from 'react'
import { Sparkles, CalendarCheck2, Flame, BrainCircuit, Sun, Moon } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'

export function AuthLayout({ title, subtitle, children }) {
  const { isDark, toggleTheme } = useTheme()

  return (
    <div className="min-h-screen flex bg-[#F7F8FC] dark:bg-[#0B1022] text-slate-900 dark:text-slate-100">
      {/* Left Hero Panel (Desktop) */}
      <div className="hidden lg:flex lg:w-[46%] xl:w-[44%] relative overflow-hidden bg-gradient-to-br from-[#2B197A] via-[#4C32C7] to-[#1D4ED8] text-white p-10 xl:p-14 flex-col justify-between">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(236,72,153,0.35),transparent_42%),radial-gradient(circle_at_85%_75%,rgba(6,182,212,0.32),transparent_45%),radial-gradient(circle_at_50%_50%,rgba(108,76,241,0.3),transparent_60%)]" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] flex items-center justify-center shadow-lg shadow-[#EC4899]/25 border border-white/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-xl font-extrabold tracking-tight">HabitFlow AI</span>
            <p className="text-xs text-indigo-100/85">Intelligent Daily Routine & Habit OS</p>
          </div>
        </div>

        <div className="relative z-10 space-y-8 my-auto py-8">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5 text-[#34D399]" />
              Built around your real daily rhythm
            </span>
            <h1 className="text-3xl xl:text-4xl font-extrabold leading-tight tracking-tight">
              One Person. One Personalized Schedule. Better Habits. A Better Life.
            </h1>
            <p className="text-sm xl:text-base text-indigo-100/90 leading-relaxed max-w-md">
              Turn your wake-up time, work hours, and life goals into a realistic daily schedule—complete with streaks, smart reminders, and an AI coach that adapts with you.
            </p>
          </div>

          <div className="grid gap-3.5 max-w-md">
            {[
              {
                icon: CalendarCheck2,
                iconBg: 'from-[#3B82F6] to-[#06B6D4]',
                title: 'AI-Crafted Daily Timeblocks',
                desc: 'Conflict-aware schedules tailored to your free windows.',
              },
              {
                icon: Flame,
                iconBg: 'from-[#F59E0B] to-[#EC4899]',
                title: 'Streaks, XP & Milestones',
                desc: 'Build lasting consistency with rewarding daily feedback.',
              },
              {
                icon: BrainCircuit,
                iconBg: 'from-[#EC4899] to-[#6C4CF1]',
                title: 'Context-Aware AI Coach',
                desc: 'Ask for adjustments, habit ideas, and weekly plans—always with your approval.',
              },
            ].map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl bg-white/10 border border-white/15 p-3.5 backdrop-blur-md"
                >
                  <div
                    className={`w-9 h-9 rounded-xl bg-gradient-to-br ${item.iconBg} text-white flex items-center justify-center shrink-0 shadow-sm`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{item.title}</p>
                    <p className="text-xs text-indigo-100/85 mt-0.5">{item.desc}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="relative z-10 text-xs text-indigo-200/80">
          HabitFlow AI · Private, personalized, and built for real consistency.
        </div>
      </div>

      {/* Right Form Area */}
      <div className="flex-1 flex flex-col min-h-screen relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#6C4CF1]/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-[#EC4899]/10 blur-3xl" />

        <div className="relative z-10 flex items-center justify-between p-4 sm:p-6">
          <div className="flex lg:hidden items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] flex items-center justify-center text-white shadow-glow-purple">
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="font-extrabold text-base">HabitFlow AI</span>
          </div>
          <div className="ml-auto">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-500/25 bg-white dark:bg-[#131B31] text-slate-600 dark:text-slate-300 hover:bg-[#F1EDFF] dark:hover:bg-indigo-950/60 transition-colors shadow-soft"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#6C4CF1]" />}
            </button>
          </div>
        </div>

        <div className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 pb-10">
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {title}
              </h2>
              {subtitle && <p className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#131B31] border border-indigo-100/90 dark:border-indigo-500/25 shadow-glass dark:shadow-glass-dark overflow-hidden">
              <div className="h-1.5 w-full bg-gradient-to-r from-[#6C4CF1] via-[#3B82F6] to-[#EC4899]" />
              <div className="p-6 sm:p-7">{children}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
