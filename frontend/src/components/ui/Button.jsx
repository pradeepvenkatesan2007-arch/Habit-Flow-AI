import React from 'react'
import { Loader2 } from 'lucide-react'

const VARIANTS = {
  primary:
    'bg-gradient-to-r from-[#6C4CF1] to-[#3B82F6] hover:from-[#5B3AE3] hover:to-[#2563EB] text-white shadow-glow-purple border border-transparent',
  pink:
    'bg-gradient-to-r from-[#EC4899] to-[#6C4CF1] hover:from-[#DB2777] hover:to-[#5B3AE3] text-white shadow-glow-pink border border-transparent',
  cyan:
    'bg-gradient-to-r from-[#3B82F6] to-[#06B6D4] hover:from-[#2563EB] hover:to-[#0891B2] text-white shadow-glow-cyan border border-transparent',
  orange:
    'bg-gradient-to-r from-[#F59E0B] to-[#F97316] hover:from-[#D97706] hover:to-[#EA580C] text-white shadow-glow-orange border border-transparent',
  emerald:
    'bg-gradient-to-r from-[#10B981] to-[#14B8A6] hover:from-[#059669] hover:to-[#0D9488] text-white shadow-glow-emerald border border-transparent',
  success:
    'bg-gradient-to-r from-[#10B981] to-[#14B8A6] hover:from-[#059669] hover:to-[#0D9488] text-white shadow-glow-emerald border border-transparent',
  danger:
    'bg-gradient-to-r from-[#F43F5E] to-[#EC4899] hover:from-[#E11D48] hover:to-[#DB2777] text-white shadow-sm shadow-rose-500/25 border border-transparent',
  secondary:
    'bg-white dark:bg-[#131B31] hover:bg-[#F1EDFF]/70 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-indigo-500/25 shadow-soft',
  ghost:
    'bg-transparent hover:bg-[#F1EDFF]/70 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-300 border border-transparent',
}

const SIZES = {
  sm: 'px-3 py-1.5 text-xs rounded-xl',
  md: 'px-4 py-2.5 text-sm rounded-xl',
  lg: 'px-5 py-3 text-base rounded-2xl',
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  )
}
