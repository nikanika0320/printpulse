'use client'
import { useState, useEffect, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { resetPassword } from '@/lib/api'
import Link from 'next/link'
import { Lock, Eye, EyeOff, ArrowLeft, CheckCircle2, XCircle } from 'lucide-react'

function ResetPasswordForm() {
  const params   = useSearchParams()
  const router   = useRouter()
  const token    = params.get('token') || ''

  const [password,  setPassword]  = useState('')
  const [confirm,   setConfirm]   = useState('')
  const [showPwd,   setShowPwd]   = useState(false)
  const [loading,   setLoading]   = useState(false)
  const [success,   setSuccess]   = useState(false)
  const [error,     setError]     = useState('')

  useEffect(() => {
    if (!token) setError('Invalid or missing reset token. Please request a new link.')
  }, [token])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      await resetPassword(token, password)
      setSuccess(true)
      setTimeout(() => router.push('/login'), 3000)
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Invalid or expired link. Please request a new one.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-pw-base flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-2">
            <div className="w-8 h-8 bg-[#1D9E75] rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">P</span>
            </div>
            <span className="text-xl font-bold text-pw-text">PrintPulse</span>
          </div>
          <p className="text-slate-500 text-sm mt-1">Printer Monitoring</p>
        </div>

        <div className="bg-pw-card border border-slate-700/50 rounded-2xl p-8">
          {success ? (
            <div className="text-center">
              <CheckCircle2 size={40} className="text-[#1D9E75] mx-auto mb-4" />
              <h2 className="text-lg font-semibold text-pw-text mb-2">Password updated!</h2>
              <p className="text-sm text-slate-400 mb-4">
                Your password has been changed. Redirecting to login…
              </p>
              <Link href="/login" className="text-sm text-[#1D9E75] hover:underline">
                Go to login now →
              </Link>
            </div>
          ) : (
            <>
              <h2 className="text-lg font-semibold text-pw-text mb-1">Set new password</h2>
              <p className="text-sm text-slate-500 mb-6">Choose a strong password for your account.</p>

              {error && !token ? (
                <div className="text-center">
                  <XCircle size={36} className="text-red-400 mx-auto mb-3" />
                  <p className="text-sm text-red-400 mb-4">{error}</p>
                  <Link href="/forgot-password" className="text-sm text-[#1D9E75] hover:underline">
                    Request a new reset link →
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      New password
                    </label>
                    <div className="relative">
                      <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        required
                        minLength={8}
                        placeholder="Minimum 8 characters"
                        className="w-full pl-9 pr-10 py-2.5 text-sm bg-pw-input border border-slate-700/50 rounded-lg text-pw-text placeholder-slate-500 focus:outline-none focus:border-[#1D9E75]/60 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd(v => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-400"
                      >
                        {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={confirm}
                        onChange={e => setConfirm(e.target.value)}
                        required
                        placeholder="Repeat password"
                        className="w-full pl-9 pr-3 py-2.5 text-sm bg-pw-input border border-slate-700/50 rounded-lg text-pw-text placeholder-slate-500 focus:outline-none focus:border-[#1D9E75]/60 transition-colors"
                      />
                    </div>
                  </div>

                  {error && (
                    <p className="text-xs text-red-400 bg-red-900/20 border border-red-700/30 rounded-lg px-3 py-2">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !password || !confirm}
                    className="w-full bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white font-medium py-2.5 rounded-lg transition-colors text-sm"
                  >
                    {loading ? 'Updating…' : 'Update password'}
                  </button>
                </form>
              )}

              <div className="mt-5 text-center">
                <Link
                  href="/login"
                  className="flex items-center justify-center gap-1.5 text-sm text-slate-500 hover:text-slate-400 transition-colors"
                >
                  <ArrowLeft size={13} />
                  Back to login
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  )
}
