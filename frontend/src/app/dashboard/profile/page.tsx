'use client'
import { useState, useEffect } from 'react'
import { updateProfile } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { useToast } from '@/contexts/ToastContext'
import Input from '@/components/ui/Input'
import { User, KeyRound, Save } from 'lucide-react'

export default function ProfilePage() {
  const { user, refreshUser } = useAuthStore()
  const { showToast } = useToast()
  const [form, setForm] = useState({ full_name: '', password: '', confirm_password: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (user) setForm(f => ({ ...f, full_name: user.full_name || '' }))
  }, [user])

  const handleSave = async () => {
    setError('')
    if (form.password && form.password !== form.confirm_password) {
      setError('Passwords do not match')
      return
    }
    if (form.password && form.password.length < 6) {
      setError('Password must be at least 6 characters')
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

  return (
    <div className="p-6 max-w-md">
      <h1 className="text-lg font-semibold text-pw-text mb-6">My Profile</h1>

      <div className="bg-pw-card border border-slate-700/50 rounded-xl p-6 space-y-6">
        {/* Account info */}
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

        {/* Name */}
        <div>
          <h2 className="text-xs font-medium text-slate-400 uppercase mb-3 flex items-center gap-2">
            <User size={12} />
            Display Name
          </h2>
          <Input
            label="Full name"
            value={form.full_name}
            onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))}
            placeholder="Jane Smith"
          />
        </div>

        {/* Password */}
        <div>
          <h2 className="text-xs font-medium text-slate-400 uppercase mb-3 flex items-center gap-2">
            <KeyRound size={12} />
            Change Password
          </h2>
          <div className="space-y-3">
            <Input
              label="New password"
              type="password"
              value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
              placeholder="Leave blank to keep current"
            />
            <Input
              label="Confirm new password"
              type="password"
              value={form.confirm_password}
              onChange={e => setForm(f => ({ ...f, confirm_password: e.target.value }))}
              placeholder="Repeat new password"
            />
          </div>
        </div>

        {error && <p className="text-red-400 text-sm">{error}</p>}

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white rounded-lg py-2.5 text-sm font-medium transition-colors"
        >
          <Save size={14} />
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </div>
  )
}
