import React from 'react'

const ACCENT_BARS = {
  purple: 'from-[#6C4CF1] to-[#3B82F6]',
  blue: 'from-[#3B82F6] to-[#06B6D4]',
  pink: 'from-[#EC4899] to-[#6C4CF1]',
  emerald: 'from-[#10B981] to-[#14B8A6]',
  orange: 'from-[#F59E0B] to-[#EC4899]',
  cyan: 'from-[#06B6D4] to-[#3B82F6]',
  rose: 'from-[#F43F5E] to-[#EC4899]',
  indigo: 'from-[#6366F1] to-[#6C4CF1]',
}

export function Card({
  children,
  className = '',
  hover = false,
  glass = false,
  accent,
  ...props
}) {
  const base = glass
    ? 'glass-card'
    : 'bg-white dark:bg-[#131B31] border border-slate-200/80 dark:border-indigo-500/20 rounded-2xl shadow-soft'
  const hoverCls = hover
    ? 'hover:-translate-y-0.5 hover:border-[#6C4CF1]/40 dark:hover:border-[#6C4CF1]/50 hover:shadow-glass transition-all duration-200'
    : 'transition-colors duration-200'

  return (
    <div className={`relative overflow-hidden ${base} ${hoverCls} ${className}`} {...props}>
      {accent && ACCENT_BARS[accent] && (
        <div className={`h-1 w-full bg-gradient-to-r ${ACCENT_BARS[accent]}`} />
      )}
      {children}
    </div>
  )
}

export function CardHeader({ children, className = '' }) {
  return (
    <div className={`px-6 pt-6 pb-3 flex items-start justify-between gap-4 ${className}`}>
      {children}
    </div>
  )
}

export function CardTitle({ children, className = '' }) {
  return (
    <h3 className={`text-base font-bold text-slate-900 dark:text-slate-100 ${className}`}>
      {children}
    </h3>
  )
}

export function CardDescription({ children, className = '' }) {
  return (
    <p className={`text-sm text-slate-500 dark:text-slate-400 mt-0.5 ${className}`}>{children}</p>
  )
}

export function CardContent({ children, className = '' }) {
  return <div className={`px-6 pb-6 ${className}`}>{children}</div>
}
