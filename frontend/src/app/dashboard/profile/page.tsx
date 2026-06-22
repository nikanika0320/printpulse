'use client'
import { useState, useEffect } from 'react'
import { updateProfile, get2FASetup, enable2FA, disable2FA } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { useToast } from '@/contexts/ToastContext'
import Input from '@/components/ui/Input'
import { User, KeyRound, Save, ShieldCheck, ShieldOff, ShieldAlert } from 'lucide-react'

export default function ProfilePage() {
  const { user, refreshUser } = useAuthStore()
  const { showToast } = useToast()
  const [form, setForm] = useState({ full_name: '', password: '', confirm_password: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // 2FA state
  const [twoFaStep, setTwoFaStep]     = useState<'idle'|'setup'|'disable'>('idle')
  const [qrUri, setQrUri]             = useState('')
  const [twoFaSecret, setTwoFaSecret] = useState('')
  const [twoFaCode, setTwoFaCode]     = useState('')
  const [twoFaLoading, setTwoFaLoading] = useState(false)
  const [twoFaError, setTwoFaError]   = useState('')
  const [twoFaEnabled, setTwoFaEnabled] = useState(false)

  useEffect(() => {
    if (user) {
      setForm(f => ({ ...f, full_name: user.full_name || '' }))
      setTwoFaEnabled(!!(user as any).totp_enabled)
    }
  }, [user])

  const handleSave = async () => {
    setError('')
    if (form.password && form.password !== form.confirm_password) {
      setError('Passwords do not match')
      return
    }
    setSaving(true)
    try {
      const payload: any = { full_name: form.full_name || null }
      if (form.password) payload.password = form.password
      await updateProfile(payload)
      await refreshUser()
      setForm(f => ({ ...f, password: '', confirm_password: '' }))
      showToast('Profile updated', 'success')
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const start2FASetup = async () => {
    setTwoFaError('')
    setTwoFaLoading(true)
    try {
      const res = await get2FASetup()
      setQrUri(res.data.qr_uri)
      setTwoFaSecret(res.data.secret)
      setTwoFaStep('setup')
      setTwoFaCode('')
    } catch {
      showToast('Failed to start 2FA setup', 'error')
    } finally {
      setTwoFaLoading(false)
    }
  }

  const confirm2FAEnable = async () => {
    setTwoFaError('')
    setTwoFaLoading(true)
    try {
      await enable2FA(twoFaCode)
      setTwoFaEnabled(true)
      setTwoFaStep('idle')
      showToast('Two-factor authentication enabled', 'success')
    } catch (e: any) {
      setTwoFaError(e.response?.data?.detail || 'Invalid code')
    } finally {
      setTwoFaLoading(false)
    }
  }

  const confirm2FADisable = async () => {
    setTwoFaError('')
    setTwoFaLoading(true)
    try {
      await disable2FA(twoFaCode)
      setTwoFaEnabled(false)
      setTwoFaStep('idle')
      showToast('Two-factor authentication disabled', 'success')
    } catch (e: any) {
      setTwoFaError(e.response?.data?.detail || 'Invalid code')
    } finally {
      setTwoFaLoading(false)
    }
  }

  return (
    <div className="p-6 max-w-md space-y-6">
      <h1 className="text-lg font-semibold text-pw-text">My Profile</h1>

      {/* Profile card */}
      <div className="bg-pw-card border border-slate-700/50 rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-4 pb-4 border-b border-slate-700/30">
          <div className="w-12 h-12 rounded-full bg-[#1D9E75]/20 border border-[#1D9E75]/30 flex items-center justify-center">
            <User size={20} className="text-[#1D9E75]" />
          </div>
          <div>
            <p className="text-sm font-medium text-pw-text">{user?.full_name || '—'}</p>
            <p className="text-xs text-slate-500 font-mono">{user?.email}</p>
            <span className={`text-xs px-2 py-0.5 rounded mt-1 inline-block ${user?.role === 'admin' ? 'bg-purple-900/30 text-purple-400' : 'bg-slate-700/30 text-slate-400'}`}>
              {user?.role}
            </span>
          </div>
        </div>

        <div>
          <h2 className="text-xs font-medium text-slate-400 uppercase mb-3 flex items-center gap-2">
            <User size={12} /> Display Name
          </h2>
          <Input label="Full name" value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} placeholder="Jane Smith" />
        </div>

        <div>
          <h2 className="text-xs font-medium text-slate-400 uppercase mb-3 flex items-center gap-2">
            <KeyRound size={12} /> Change Password
          </h2>
          <p className="text-xs text-slate-500 mb-3">Min 8 characters, uppercase, lowercase, number and special character required.</p>
          <div className="space-y-3">
            <Input label="New password" type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} placeholder="Leave blank to keep current" />
            <Input label="Confirm new password" type="password" value={form.confirm_password} onChange={e => setForm(f => ({ ...f, confirm_password: e.target.value }))} placeholder="Repeat new password" />
          </div>
        </div>

        {error && <p className="text-red-400 text-sm">{error}</p>}

        <button onClick={handleSave} disabled={saving} className="w-full flex items-center justify-center gap-2 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white rounded-lg py-2.5 text-sm font-medium transition-colors">
          <Save size={14} />
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      {/* 2FA card */}
      <div className="bg-pw-card border border-slate-700/50 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            {twoFaEnabled
              ? <ShieldCheck size={16} className="text-[#1D9E75]" />
              : <ShieldAlert size={16} className="text-slate-400" />}
            <h2 className="text-sm font-semibold text-pw-text">Two-Factor Authentication</h2>
          </div>
          <span className={`text-xs px-2 py-0.5 rounded font-medium ${twoFaEnabled ? 'bg-[#1D9E75]/20 text-[#1D9E75]' : 'bg-slate-700/30 text-slate-400'}`}>
            {twoFaEnabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        {twoFaStep === 'idle' && (
          <>
            <p className="text-sm text-slate-400 mb-4">
              {twoFaEnabled
                ? 'Your account is protected with a time-based one-time password (TOTP) from an authenticator app.'
                : 'Add an extra layer of security. Use Google Authenticator, Authy, or any TOTP app.'}
            </p>
            {twoFaEnabled ? (
              <button onClick={() => { setTwoFaStep('disable'); setTwoFaCode(''); setTwoFaError('') }}
                className="flex items-center gap-2 text-sm text-red-400 hover:text-red-300 border border-red-800/40 hover:border-red-600/50 px-4 py-2 rounded-lg transition-colors">
                <ShieldOff size={14} /> Disable 2FA
              </button>
            ) : (
              <button onClick={start2FASetup} disabled={twoFaLoading}
                className="flex items-center gap-2 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                <ShieldCheck size={14} /> {twoFaLoading ? 'Loading…' : 'Set up 2FA'}
              </button>
            )}
          </>
        )}

        {twoFaStep === 'setup' && (
          <div className="space-y-4">
            <p className="text-sm text-slate-400">Scan this QR code with your authenticator app, then enter the 6-digit code to confirm.</p>
            {qrUri && <img src={qrUri} alt="2FA QR Code" className="w-44 h-44 border border-slate-700 rounded-lg p-1 bg-white" />}
            <div>
              <p className="text-xs text-slate-500 mb-1">Or enter this key manually:</p>
              <code className="text-xs text-[#1D9E75] bg-pw-base px-2 py-1 rounded font-mono break-all">{twoFaSecret}</code>
            </div>
            <input
              type="text"
              value={twoFaCode}
              onChange={e => setTwoFaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              maxLength={6}
              className="w-full bg-pw-input border border-slate-700 rounded-lg px-3 py-2.5 text-pw-text text-xl text-center tracking-widest focus:outline-none focus:border-[#1D9E75] transition-colors"
            />
            {twoFaError && <p className="text-red-400 text-sm">{twoFaError}</p>}
            <div className="flex gap-3">
              <button onClick={confirm2FAEnable} disabled={twoFaLoading || twoFaCode.length !== 6}
                className="flex-1 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white rounded-lg py-2.5 text-sm font-medium transition-colors">
                {twoFaLoading ? 'Verifying…' : 'Activate 2FA'}
              </button>
              <button onClick={() => setTwoFaStep('idle')} className="px-4 border border-slate-700 text-slate-400 hover:text-slate-300 rounded-lg text-sm transition-colors">
                Cancel
              </button>
            </div>
          </div>
        )}

        {twoFaStep === 'disable' && (
          <div className="space-y-4">
            <p className="text-sm text-slate-400">Enter the current 6-digit code from your authenticator app to disable 2FA.</p>
            <input
              type="text"
              value={twoFaCode}
              onChange={e => setTwoFaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              maxLength={6}
              className="w-full bg-pw-input border border-slate-700 rounded-lg px-3 py-2.5 text-pw-text text-xl text-center tracking-widest focus:outline-none focus:border-[#1D9E75] transition-colors"
            />
            {twoFaError && <p className="text-red-400 text-sm">{twoFaError}</p>}
            <div className="flex gap-3">
              <button onClick={confirm2FADisable} disabled={twoFaLoading || twoFaCode.length !== 6}
                className="flex-1 bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white rounded-lg py-2.5 text-sm font-medium transition-colors">
                {twoFaLoading ? 'Verifying…' : 'Disable 2FA'}
              </button>
              <button onClick={() => setTwoFaStep('idle')} className="px-4 border border-slate-700 text-slate-400 hover:text-slate-300 rounded-lg text-sm transition-colors">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
