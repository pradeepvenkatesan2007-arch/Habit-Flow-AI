import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Input, Modal, ErrorBanner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { extractApiError } from '../../lib/api'

export function GoogleSignInButton({ label = 'Continue with Google' }) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [credential, setCredential] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const { loginWithGoogle } = useAuth()
  const { success } = useToast()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!credential.trim() && !email.trim()) {
      setError('Enter your Google email or paste an OAuth ID token credential.')
      return
    }
    setLoading(true)
    try {
      const payload = credential.trim()
        ? { credential: credential.trim(), email: email.trim() || undefined, name: name.trim() || undefined }
        : {
            credential: `dev-google-${email.trim()}`,
            email: email.trim(),
            name: name.trim() || email.trim().split('@')[0],
            google_id: `google_${email.trim().toLowerCase()}`,
          }
      const data = await loginWithGoogle(payload)
      const userObj = data?.user || data
      success('Signed in with Google', `Welcome${userObj?.email ? `, ${userObj.email}` : ''}!`)
      setOpen(false)
      navigate(userObj?.onboarding_completed ? '/dashboard' : '/onboarding', { replace: true })
    } catch (err) {
      setError(extractApiError(err, 'Google sign-in failed.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-indigo-100 dark:border-indigo-500/25 bg-[#EFF6FF]/60 dark:bg-[#0B1022]/80 hover:bg-[#EFF6FF] dark:hover:bg-indigo-950/60 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-100 shadow-soft transition-all hover:-translate-y-0.5"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        <span>{label}</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Sign in with Google"
        description="Connect your Google account via OAuth token or local Google sign-in."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}

          <Input
            label="Google Email"
            type="email"
            placeholder="alex@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required={!credential.trim()}
          />

          <Input
            label="Full Name"
            type="text"
            placeholder="Alex Rivera"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <Input
            label="Google ID Token (Optional — for production Google GSI)"
            type="text"
            placeholder="Leave blank in local mode"
            value={credential}
            onChange={(e) => setCredential(e.target.value)}
            hint="When GOOGLE_CLIENT_ID is unconfigured locally, email + name completes Google OAuth cleanly."
          />

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={loading}>
              Continue with Google
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}
