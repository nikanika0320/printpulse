'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/auth'
import PrintPulseLogo from '@/components/ui/PrintPulseLogo'
import Link from 'next/link'
import { verify2FALogin } from '@/lib/api'

export default function LoginPage() {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  // 2FA step state
  const [twoFaToken, setTwoFaToken] = useState<string | null>(null)
  const [twoFaCode, setTwoFaCode]   = useState('')

  const { login, user } = useAuthStore()
  const router = useRouter()

  useEffect(() => {
    if (user) router.push('/dashboard')
  }, [user, router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await login(email, password)
      if ((res as any)?.must_setup_2fa) {
        router.push(`/setup-2fa?token=${(res as any).setup_2fa_token}`)
      } else if ((res as any)?.requires_2fa) {
        setTwoFaToken((res as any).two_fa_token)
      } else {
        router.push('/dashboard')
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Login failed. Check your credentials.')
    } finally {
      setLoading(false)
    }
  }

  const handle2FA = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await verify2FALogin(twoFaToken!, twoFaCode)
      const { access_token, role, user_id } = res.data
      localStorage.setItem('pw_token', access_token)
      localStorage.setItem('pw_user', JSON.stringify({ id: user_id, role }))
      router.push('/dashboard')
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Invalid code. Try again.')
    } finally {
      setLoading(false)
    }
  }

  if (twoFaToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-pw-base">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="flex items-center justify-center gap-2.5 mb-2">
              <PrintPulseLogo className="w-8 h-8" />
              <span className="text-xl font-semibold text-pw-text tracking-tight">PrintPulse</span>
            </div>
            <p className="text-slate-400 text-sm">Two-factor authentication</p>
          </div>
          <div className="bg-pw-card border border-slate-700/50 rounded-xl p-6">
            <p className="text-sm text-slate-400 mb-4">
              Enter the 6-digit code from your authenticator app.
            </p>
            <form onSubmit={handle2FA} className="space-y-4">
              <input
                type="text"
                value={twoFaCode}
                onChange={e => setTwoFaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                autoFocus
                placeholder="000000"
                maxLength={6}
                className="w-full bg-pw-input border border-slate-700 rounded-lg px-3 py-3 text-pw-text text-2xl text-center tracking-widest placeholder-slate-600 focus:outline-none focus:border-[#1D9E75] transition-colors"
              />
              {error && (
                <div className="bg-red-900/30 border border-red-700/50 rounded-lg px-3 py-2 text-red-400 text-sm">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading || twoFaCode.length !== 6}
                className="w-full bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
              >
                {loading ? 'Verifying...' : 'Verify'}
              </button>
              <button
                type="button"
                onClick={() => { setTwoFaToken(null); setError('') }}
                className="w-full text-slate-500 hover:text-slate-300 text-sm py-1 transition-colors"
              >
                ← Back to login
              </button>
            </form>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-pw-base">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2.5 mb-2">
            <PrintPulseLogo className="w-8 h-8" />
            <span className="text-xl font-semibold text-pw-text tracking-tight">PrintPulse</span>
          </div>
          <p className="text-slate-400 text-sm">Sign in to your account</p>
        </div>

        <div className="bg-pw-card border border-slate-700/50 rounded-xl p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoFocus
                className="w-full bg-pw-input border border-slate-700 rounded-lg px-3 py-2.5 text-pw-text text-sm placeholder-slate-600 focus:outline-none focus:border-[#1D9E75] transition-colors"
                placeholder="admin@company.local"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm text-slate-400">Password</label>
                <Link href="/forgot-password" className="text-xs text-slate-500 hover:text-[#1D9E75] transition-colors">
                  Forgot password?
                </Link>
              </div>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                className="w-full bg-pw-input border border-slate-700 rounded-lg px-3 py-2.5 text-pw-text text-sm placeholder-slate-600 focus:outline-none focus:border-[#1D9E75] transition-colors"
                placeholder="••••••••"
              />
            </div>
            {error && (
              <div className="bg-red-900/30 border border-red-700/50 rounded-lg px-3 py-2 text-red-400 text-sm">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </div>
        <p className="text-center text-slate-600 text-xs mt-4">PrintPulse · Network Printer Monitoring</p>
      </div>
    </div>
  )
}
