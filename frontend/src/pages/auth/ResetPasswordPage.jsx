import React, { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { KeyRound, Lock, ArrowLeft } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Button, Input, ErrorBanner, SuccessBanner } from '../../components/ui'
import { authApi, extractApiError } from '../../lib/api'
import { useToast } from '../../context/ToastContext'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const [token, setToken] = useState(() => searchParams.get('token') || '')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const { success } = useToast()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!token.trim()) {
      setError('Reset token is required.')
      return
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      await authApi.resetPassword({ token: token.trim(), new_password: newPassword })
      setDone(true)
      success('Password updated!', 'You can now sign in with your new password.')
      setTimeout(() => navigate('/login'), 1500)
    } catch (err) {
      setError(extractApiError(err, 'Invalid or expired reset token.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Choose a strong new password for your HabitFlow AI account."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBanner message={error} />}
        {done && <SuccessBanner message="Password reset successful! Redirecting to login..." />}

        <Input
          label="Reset Token"
          type="text"
          icon={KeyRound}
          placeholder="Paste your reset token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          required
        />

        <Input
          label="New Password"
          type="password"
          icon={Lock}
          placeholder="At least 6 characters"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />

        <Input
          label="Confirm New Password"
          type="password"
          icon={Lock}
          placeholder="Re-enter new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />

        <Button type="submit" loading={loading} variant="emerald" className="w-full">
          Update Password
        </Button>

        <div className="text-center pt-1">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-[#6C4CF1] dark:hover:text-indigo-300"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Sign In
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
