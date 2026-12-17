import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mail, Lock, User, ArrowRight } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { GoogleSignInButton } from './GoogleSignInButton'
import { Button, Input, ErrorBanner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { extractApiError } from '../../lib/api'

export function RegisterPage() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const { register } = useAuth()
  const { success } = useToast()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      await register(fullName.trim(), email.trim(), password)
      success('Account created!', "Let's personalize your daily schedule in 4 quick steps.")
      navigate('/onboarding', { replace: true })
    } catch (err) {
      setError(extractApiError(err, 'Could not create account.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Create your HabitFlow account"
      subtitle="Build a schedule tailored to your energy, work hours, and goals."
    >
      <div className="space-y-5">
        <GoogleSignInButton label="Sign up with Google" />

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-indigo-100 dark:border-indigo-500/20" />
          <span className="mx-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            or register with email
          </span>
          <div className="flex-grow border-t border-indigo-100 dark:border-indigo-500/20" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}

          <Input
            label="Full Name"
            type="text"
            icon={User}
            placeholder="Alex Rivera"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />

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

          <Input
            label="Password"
            type="password"
            icon={Lock}
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="new-password"
          />

          <Input
            label="Confirm Password"
            type="password"
            icon={Lock}
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            autoComplete="new-password"
          />

          <Button type="submit" loading={loading} variant="pink" className="w-full">
            <span>Create Account</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </form>

        <p className="text-center text-sm text-slate-500 dark:text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-[#6C4CF1] dark:text-indigo-400 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}
