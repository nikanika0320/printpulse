'use client'
import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { getForced2FASetup, confirmForced2FA } from '@/lib/api'
import { setToken, setUser } from '@/lib/auth'
import PrintPulseLogo from '@/components/ui/PrintPulseLogo'
import { ShieldCheck, Smartphone } from 'lucide-react'

function Setup2FAContent() {
  const router = useRouter()
  const params = useSearchParams()
  const setupToken = params.get('token')

  const [step, setStep]       = useState<'loading'|'scan'|'verify'>('loading')
  const [qrUri, setQrUri]     = useState('')
  const [secret, setSecret]   = useState('')
  const [code, setCode]       = useState('')
  const [error, setError]     = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!setupToken) { router.replace('/login'); return }
    getForced2FASetup(setupToken)
      .then(res => {
        setQrUri(res.data.qr_uri)
        setSecret(res.data.secret)
        setStep('scan')
      })
      .catch(() => router.replace('/login'))
  }, [setupToken, router])

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await confirmForced2FA(setupToken!, code)
      const { access_token, role, user_id } = res.data
      setToken(access_token)
      setUser({ id: user_id, role })
      router.replace('/dashboard')
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Invalid code. Try again.')
    } finally {
      setLoading(false)
    }
  }

  if (step === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-pw-base">
        <p className="text-slate-400 text-sm">Loading…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-pw-base px-4">
      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2.5 mb-2">
            <PrintPulseLogo className="w-8 h-8" />
            <span className="text-xl font-semibold text-pw-text tracking-tight">PrintPulse</span>
          </div>
          <p className="text-slate-400 text-sm">Two-Factor Authentication Required</p>
        </div>

        <div className="bg-pw-card border border-slate-700/50 rounded-xl p-6">
          {/* Security notice */}
          <div className="bg-[#1D9E75]/10 border border-[#1D9E75]/30 rounded-lg px-4 py-3 mb-5">
            <div className="flex items-start gap-2.5">
              <ShieldCheck size={15} className="text-[#1D9E75] flex-shrink-0 mt-0.5" />
              <p className="text-xs text-slate-300 leading-relaxed">
                Your organization requires two-factor authentication. Set it up once and you'll be asked for a code every time you sign in.
              </p>
            </div>
          </div>

          {step === 'scan' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-pw-text mb-3">
                <Smartphone size={15} className="text-slate-400" />
                Step 1 — Scan with your authenticator app
              </div>
              <p className="text-xs text-slate-400">
                Use <strong>Google Authenticator</strong>, <strong>Authy</strong>, or any TOTP app.
              </p>

              {qrUri && (
                <div className="flex justify-center">
                  <img src={qrUri} alt="2FA QR Code" className="w-48 h-48 bg-white rounded-xl p-2 border border-slate-600" />
                </div>
              )}

              <div>
                <p className="text-xs text-slate-500 mb-1">Can't scan? Enter this key manually:</p>
                <code className="block text-xs text-[#1D9E75] bg-pw-base border border-slate-700 px-3 py-2 rounded-lg font-mono break-all">
                  {secret}
                </code>
              </div>

              <button
                onClick={() => setStep('verify')}
                className="w-full bg-[#1D9E75] hover:bg-[#0F6E56] text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
              >
                I've scanned it — Next →
              </button>
            </div>
          )}

          {step === 'verify' && (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-pw-text mb-3">
                <ShieldCheck size={15} className="text-[#1D9E75]" />
                Step 2 — Enter the 6-digit code
              </div>
              <p className="text-xs text-slate-400">
                Open your authenticator app and enter the code shown for PrintPulse.
              </p>
              <input
                type="text"
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                maxLength={6}
                autoFocus
                className="w-full bg-pw-input border border-slate-700 rounded-lg px-3 py-3 text-pw-text text-2xl text-center tracking-widest placeholder-slate-600 focus:outline-none focus:border-[#1D9E75] transition-colors"
              />
              {error && (
                <div className="bg-red-900/30 border border-red-700/50 rounded-lg px-3 py-2 text-red-400 text-xs">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading || code.length !== 6}
                className="w-full bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
              >
                {loading ? 'Verifying…' : 'Activate & Sign in'}
              </button>
              <button type="button" onClick={() => setStep('scan')} className="w-full text-slate-500 hover:text-slate-300 text-xs py-1 transition-colors">
                ← Back to QR code
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-slate-600 text-xs mt-4">
          PrintPulse · Two-factor authentication is mandatory for all users
        </p>
      </div>
    </div>
  )
}

export default function Setup2FAPage() {
  return (
    <Suspense>
      <Setup2FAContent />
    </Suspense>
  )
}
