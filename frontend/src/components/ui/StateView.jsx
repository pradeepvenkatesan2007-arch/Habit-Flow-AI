import React from 'react'
import { AlertCircle, CheckCircle2, Inbox, Loader2, Sparkles } from 'lucide-react'
import { Button } from './Button'

export function LoadingSpinner({ label = 'Loading...', size = 'md', className = '' }) {
  const iconCls = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-8 h-8' : 'w-6 h-6'
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2.5 py-8 text-slate-500 dark:text-slate-400 ${className}`}
    >
      <Loader2 className={`${iconCls} animate-spin text-[#6C4CF1] dark:text-indigo-400`} />
      {label && <span className="text-sm font-medium">{label}</span>}
    </div>
  )
}

export function PageLoader({ message = 'Preparing your workspace...' }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#F7F8FC] dark:bg-[#0B1022]">
      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#6C4CF1] via-[#3B82F6] to-[#EC4899] flex items-center justify-center text-white shadow-glow-purple">
        <Sparkles className="w-7 h-7 animate-pulse" />
      </div>
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
        <Loader2 className="w-4 h-4 animate-spin text-[#6C4CF1]" />
        <span>{message}</span>
      </div>
    </div>
  )
}

export function SkeletonCard({ lines = 3, className = '' }) {
  return (
    <div className={`saas-card p-6 space-y-3 animate-pulse ${className}`}>
      <div className="h-4 w-1/3 bg-[#F1EDFF] dark:bg-indigo-950/60 rounded-md" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`h-3 bg-slate-100 dark:bg-slate-800/70 rounded-md ${
            idx === lines - 1 ? 'w-2/3' : 'w-full'
          }`}
        />
      ))}
    </div>
  )
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}) {
  return (
    <div
      className={`saas-card p-8 text-center flex flex-col items-center justify-center gap-3 border-dashed border-indigo-200 dark:border-indigo-500/30 bg-gradient-to-b from-[#F1EDFF]/40 to-white dark:from-[#6C4CF1]/5 dark:to-[#131B31] ${className}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#6C4CF1]/15 to-[#3B82F6]/15 border border-[#6C4CF1]/20 flex items-center justify-center text-[#6C4CF1] dark:text-indigo-300">
        <Icon className="w-6 h-6" />
      </div>
      <div className="max-w-sm space-y-1">
        <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h4>
        {description && <p className="text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      {actionLabel && onAction && (
        <Button onClick={onAction} size="sm" className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  )
}

export function ErrorBanner({ message, onRetry, className = '' }) {
  if (!message) return null
  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border border-rose-200 dark:border-rose-500/35 bg-rose-50/90 dark:bg-rose-950/40 p-3.5 text-sm text-rose-700 dark:text-rose-300 ${className}`}
      role="alert"
    >
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-500" />
      <div className="flex-1 min-w-0 leading-relaxed">{message}</div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="text-xs font-semibold underline underline-offset-2 hover:opacity-80 shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  )
}

export function SuccessBanner({ message, className = '' }) {
  if (!message) return null
  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-500/35 bg-[#ECFDF5] dark:bg-emerald-950/40 p-3.5 text-sm text-emerald-700 dark:text-emerald-300 ${className}`}
    >
      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#10B981]" />
      <div className="flex-1 min-w-0 leading-relaxed">{message}</div>
    </div>
  )
}
