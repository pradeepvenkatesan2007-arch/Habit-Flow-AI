import React, { createContext, useContext, useState, useCallback } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

const ToastContext = createContext({
  toast: () => {},
  success: () => {},
  error: () => {},
  info: () => {},
})

let toastSeq = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const pushToast = useCallback(
    ({ title, description, variant = 'info', duration = 4000 }) => {
      const id = ++toastSeq
      setToasts((prev) => [...prev.slice(-4), { id, title, description, variant }])
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration)
      }
      return id
    },
    [dismiss]
  )

  const success = useCallback(
    (title, description) => pushToast({ title, description, variant: 'success' }),
    [pushToast]
  )
  const error = useCallback(
    (title, description) => pushToast({ title, description, variant: 'error', duration: 5500 }),
    [pushToast]
  )
  const info = useCallback(
    (title, description) => pushToast({ title, description, variant: 'info' }),
    [pushToast]
  )

  return (
    <ToastContext.Provider value={{ toast: pushToast, success, error, info }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        <AnimatePresence>
          {toasts.map((t) => {
            const Icon =
              t.variant === 'success' ? CheckCircle2 : t.variant === 'error' ? AlertCircle : Info
            const colors =
              t.variant === 'success'
                ? 'border-emerald-200 dark:border-emerald-800/70 bg-white/95 dark:bg-slate-900/95 text-emerald-700 dark:text-emerald-300'
                : t.variant === 'error'
                ? 'border-rose-200 dark:border-rose-800/70 bg-white/95 dark:bg-slate-900/95 text-rose-700 dark:text-rose-300'
                : 'border-brand-200 dark:border-brand-800/70 bg-white/95 dark:bg-slate-900/95 text-brand-700 dark:text-brand-300'
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-lg backdrop-blur-md ${colors}`}
              >
                <Icon className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.title}</p>
                  {t.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {t.description}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => dismiss(t.id)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                  aria-label="Close notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
