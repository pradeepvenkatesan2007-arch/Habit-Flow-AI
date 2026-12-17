import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, ArrowLeft, KeyRound } from 'lucide-react'
import { AuthLayout } from './AuthLayout'
import { Button, Input, ErrorBanner, SuccessBanner } from '../../components/ui'
import { authApi, extractApiError } from '../../lib/api'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [devToken, setDevToken] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')
    setDevToken('')
    setLoading(true)
    try {
      const res = await authApi.forgotPassword({ email: email.trim() })
      setSuccessMsg(
        res?.message || 'If an account exists for that email, password reset instructions have been generated.'
      )
      if (res?.dev_reset_token) {
        setDevToken(res.dev_reset_token)
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to process password reset request.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your email address and we'll generate a secure reset link."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBanner message={error} />}
        {successMsg && <SuccessBanner message={successMsg} />}

        {devToken && (
          <div className="rounded-2xl surface-pastel-purple p-3.5 text-xs space-y-2">
            <p className="font-bold text-[#6C4CF1] dark:text-[#CBB9FE]">
              Local Dev Reset Token (SMTP not configured):
            </p>
            <code className="block break-all rounded-xl bg-white dark:bg-[#0B1022] px-2.5 py-1.5 border border-[#6C4CF1]/20 font-mono text-[11px]">
              {devToken}
            </code>
            <Link
              to={`/reset-password?token=${encodeURIComponent(devToken)}`}
              className="inline-flex items-center gap-1.5 font-bold text-[#6C4CF1] dark:text-indigo-300 hover:underline"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Continue to Reset Password →
            </Link>
          </div>
        )}

        <Input
          label="Email Address"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Button type="submit" loading={loading} variant="cyan" className="w-full">
          Send Reset Link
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
