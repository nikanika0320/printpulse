'use client'
import { useState } from 'react'
import { forgotPassword } from '@/lib/api'
import Link from 'next/link'
import { Mail, ArrowLeft, CheckCircle2 } from 'lucide-react'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await forgotPassword(email)
      setSent(true)
    } catch {
      setError('Something went wrong. Please try again.')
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
          {sent ? (
            <div className="text-center">
              <CheckCircle2 size={40} className="text-[#1D9E75] mx-auto mb-4" />
              <h2 className="text-lg font-semibold text-pw-text mb-2">Check your email</h2>
              <p className="text-sm text-slate-400 mb-6">
                If <span className="text-pw-text font-medium">{email}</span> is registered,
                you&apos;ll receive a reset link within a few minutes.
              </p>
              <p className="text-xs text-slate-500 mb-6">
                Didn&apos;t receive it? Check your spam folder or contact your admin.
              </p>
              <Link
                href="/login"
                className="flex items-center justify-center gap-2 text-sm text-slate-400 hover:text-pw-text transition-colors"
              >
                <ArrowLeft size={14} />
                Back to login
              </Link>
            </div>
          ) : (
            <>
              <h2 className="text-lg font-semibold text-pw-text mb-1">Forgot password?</h2>
              <p className="text-sm text-slate-500 mb-6">
                Enter your email and we&apos;ll send you a reset link.
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      required
                      placeholder="you@company.com"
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
                  disabled={loading || !email}
                  className="w-full bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white font-medium py-2.5 rounded-lg transition-colors text-sm"
                >
                  {loading ? 'Sending…' : 'Send reset link'}
                </button>
              </form>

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
