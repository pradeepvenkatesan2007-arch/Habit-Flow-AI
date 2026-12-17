import React from 'react'

const TONES = {
  neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800/90 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70',
  brand: 'bg-[#F1EDFF] text-[#6C4CF1] dark:bg-[#6C4CF1]/20 dark:text-[#CBB9FE] border border-[#6C4CF1]/25 dark:border-[#6C4CF1]/35',
  purple: 'bg-[#F1EDFF] text-[#6C4CF1] dark:bg-[#6C4CF1]/20 dark:text-[#CBB9FE] border border-[#6C4CF1]/25 dark:border-[#6C4CF1]/35',
  blue: 'bg-[#EFF6FF] text-[#2563EB] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD] border border-[#3B82F6]/25 dark:border-[#3B82F6]/35',
  cyan: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300 border border-cyan-200/80 dark:border-cyan-500/35',
  pink: 'bg-[#FDF2F8] text-[#DB2777] dark:bg-[#EC4899]/20 dark:text-[#F9A8D4] border border-[#EC4899]/25 dark:border-[#EC4899]/35',
  orange: 'bg-amber-50 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 border border-orange-200/80 dark:border-orange-500/35',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/35',
  warning: 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/35',
  emerald: 'bg-[#ECFDF5] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7] border border-[#10B981]/25 dark:border-[#10B981]/35',
  success: 'bg-[#ECFDF5] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7] border border-[#10B981]/25 dark:border-[#10B981]/35',
  teal: 'bg-teal-50 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300 border border-teal-200/80 dark:border-teal-500/35',
  rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/35',
  danger: 'bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/35',
  indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/35',
}

export function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-tight ${
        TONES[tone] || TONES.neutral
      } ${className}`}
    >
      {children}
    </span>
  )
}
