import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mail, Lock, ArrowRight } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { GoogleSignInButton } from './GoogleSignInButton'
import { Button, Input, ErrorBanner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { extractApiError } from '../../lib/api'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const { login } = useAuth()
  const { success } = useToast()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await login(email.trim(), password)
      const userObj = data?.user || data
      success('Welcome back!', 'Your personalized dashboard is ready.')
      navigate(userObj?.onboarding_completed ? '/dashboard' : '/onboarding', { replace: true })
    } catch (err) {
      setError(extractApiError(err, 'Invalid email or password.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to view today's AI schedule, streaks, and focus blocks."
    >
      <div className="space-y-5">
        <GoogleSignInButton />

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-indigo-100 dark:border-indigo-500/20" />
          <span className="mx-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            or continue with email
          </span>
          <div className="flex-grow border-t border-indigo-100 dark:border-indigo-500/20" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}

          <Input
            label="Email Address"
            type="email"
            icon={Mail}
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-[#6C4CF1] dark:text-indigo-400 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6C4CF1]/75 dark:text-indigo-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type="password"
                className="saas-input pl-10"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
          </div>

          <Button type="submit" loading={loading} className="w-full">
            <span>Sign In</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </form>

        <p className="text-center text-sm text-slate-500 dark:text-slate-400">
          New to HabitFlow AI?{' '}
          <Link to="/register" className="font-bold text-[#6C4CF1] dark:text-indigo-400 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}
