'use client'
import { useState, useEffect, useCallback } from 'react'
import {
  getChannels, upsertChannel, getUsers, createUser, updateUser, deleteUser,
  getPrinters, testChannel, getAuditLogs, downloadPdfReport, getLicenseStatus,
  adminReset2FA, adminUnlockUser, adminResetPassword,
} from '@/lib/api'
import { NotificationChannel, User, AuditLogEntry } from '@/types'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import Modal from '@/components/ui/Modal'
import { Save, Plus, Trash2, Mail, Send, Hash, Webhook, FlaskConical, Printer, Users, CheckCircle2, Pencil, ClipboardList, FileText, Download, Key, Zap, ShieldOff, LockOpen, KeyRound, ShieldCheck } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { useToast } from '@/contexts/ToastContext'

const CHANNEL_ICONS: Record<string, any> = {
  email: Mail, telegram: Send, slack: Hash, webhook: Webhook
}

export default function SettingsPage() {
  const { user } = useAuthStore()
  const { showToast } = useToast()
  const isAdmin = user?.role === 'admin'
  const [channels, setChannels] = useState<NotificationChannel[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [printerCount, setPrinterCount] = useState<number | null>(null)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([])
  const [activeChannel, setActiveChannel] = useState<string | null>(null)
  const [channelForm, setChannelForm] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [testing, setTesting] = useState<string | null>(null)
  const [userModal, setUserModal] = useState(false)
  const [editModal, setEditModal] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [newUser, setNewUser] = useState({ email: '', full_name: '', password: '', role: 'operator' })
  const [editForm, setEditForm] = useState({ full_name: '', role: 'operator', password: '', is_active: true })
  const [userError, setUserError] = useState('')
  const [editError, setEditError] = useState('')
  const [pdfLoading, setPdfLoading] = useState(false)
  const [license, setLicense] = useState<any>(null)

  const load = useCallback(async () => {
    const [ch, us, pr, al] = await Promise.all([
      getChannels(),
      isAdmin ? getUsers() : Promise.resolve({ data: [] }),
      getPrinters(),
      isAdmin ? getAuditLogs(50) : Promise.resolve({ data: [] }),
    ])
    setChannels(ch.data); setUsers(us.data); setPrinterCount(pr.data.length)
    setAuditLogs(al.data)
    try { const lic = await getLicenseStatus(); setLicense(lic.data) } catch {}
  }, [isAdmin])

  useEffect(() => { load() }, [load])

  const getChannelConfig = (type: string) => channels.find(c => c.channel === type)?.config || {}

  const handleSaveChannel = async (type: string) => {
    setSaving(true)
    try {
      await upsertChannel(type, { channel: type, config: channelForm, is_active: true })
      setSaved(type); setTimeout(() => setSaved(null), 2000)
      showToast(`${type} channel saved`, 'success')
      load()
    } finally { setSaving(false) }
  }

  const handleTestChannel = async (type: string) => {
    setTesting(type)
    try {
      await testChannel(type)
      showToast(`Test notification sent via ${type}`, 'success')
    } catch (e: any) {
      showToast(e.response?.data?.detail || `Test failed: ${type}`, 'error')
    } finally { setTesting(null) }
  }

  const channelFields: Record<string, { key: string; label: string; placeholder?: string; type?: string }[]> = {
    email: [
      { key: 'host',     label: 'SMTP Host',       placeholder: 'smtp.gmail.com' },
      { key: 'port',     label: 'Port',             placeholder: '587', type: 'number' },
      { key: 'username', label: 'Username',         placeholder: 'user@gmail.com' },
      { key: 'password', label: 'Password',         type: 'password' },
      { key: 'from',     label: 'From address',     placeholder: 'printpulse@company.com' },
      { key: 'to',       label: 'Send alerts to',   placeholder: 'it@company.com' },
    ],
    telegram: [
      { key: 'bot_token', label: 'Bot Token', placeholder: '123456:ABC...' },
      { key: 'chat_id',   label: 'Chat ID',   placeholder: '-1001234567890' },
    ],
    slack: [
      { key: 'webhook_url', label: 'Webhook URL', placeholder: 'https://hooks.slack.com/services/...' },
    ],
    webhook: [
      { key: 'url', label: 'Webhook URL', placeholder: 'https://your-server.com/webhook' },
    ],
  }

  const handleCreateUser = async () => {
    setUserError('')
    try {
      await createUser(newUser)
      setUserModal(false)
      setNewUser({ email: '', full_name: '', password: '', role: 'operator' })
      showToast('User created', 'success')
      load()
    } catch (e: any) {
      setUserError(e.response?.data?.detail || 'Failed to create user')
    }
  }

  const openEditUser = (u: User) => {
    setEditingUser(u)
    setEditForm({ full_name: u.full_name || '', role: u.role, password: '', is_active: u.is_active })
    setEditError('')
    setEditModal(true)
  }

  const handleEditUser = async () => {
    if (!editingUser) return
    setEditError('')
    try {
      const payload: any = {
        full_name: editForm.full_name || null,
        role: editForm.role,
        is_active: editForm.is_active,
      }
      if (editForm.password) payload.password = editForm.password
      await updateUser(editingUser.id, payload)
      setEditModal(false)
      showToast('User updated', 'success')
      load()
    } catch (e: any) {
      setEditError(e.response?.data?.detail || 'Failed to update user')
    }
  }

  const activeChannels = channels.filter(c => c.is_active)

  return (
    <div className="p-6 max-w-3xl">
      <h1 className="text-lg font-semibold text-pw-text mb-6">Settings</h1>

      {/* System stats */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="bg-pw-card border border-slate-700/50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Printer size={14} className="text-slate-500" />
            <p className="text-xs text-slate-500">Monitored printers</p>
          </div>
          <p className="text-2xl font-semibold text-pw-text">{printerCount ?? '—'}</p>
        </div>
        <div className="bg-pw-card border border-slate-700/50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle2 size={14} className="text-slate-500" />
            <p className="text-xs text-slate-500">Active channels</p>
          </div>
          <p className="text-2xl font-semibold text-pw-text">{activeChannels.length}</p>
        </div>
        <div className="bg-pw-card border border-slate-700/50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Users size={14} className="text-slate-500" />
            <p className="text-xs text-slate-500">Users</p>
          </div>
          <p className="text-2xl font-semibold text-pw-text">{users.length || '—'}</p>
        </div>
      </div>

      <section className="mb-8">
        <h2 className="text-sm font-medium text-slate-400 mb-4">Notification Channels</h2>
        <div className="space-y-3">
          {['email', 'telegram', 'slack', 'webhook'].map(type => {
            const Icon = CHANNEL_ICONS[type] || Mail
            const isOpen = activeChannel === type
            const existing = getChannelConfig(type)
            const configured = !!channels.find(c => c.channel === type)?.is_active
            return (
              <div key={type} className="bg-pw-card border border-slate-700/50 rounded-xl overflow-hidden">
                <button
                  onClick={() => {
                    if (!isOpen) { setChannelForm(existing); setActiveChannel(type) }
                    else setActiveChannel(null)
                  }}
                  className="w-full flex items-center justify-between px-4 py-3 text-left"
                >
                  <div className="flex items-center gap-3">
                    <Icon size={15} className="text-slate-400" />
                    <span className="text-sm font-medium text-pw-text capitalize">{type}</span>
                    {configured && (
                      <span className="text-xs text-emerald-400 bg-emerald-900/20 border border-emerald-700/30 px-1.5 py-0.5 rounded">Configured</span>
                    )}
                  </div>
                  <span className="text-slate-500 text-xs">{isOpen ? '▲' : '▼'}</span>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 border-t border-slate-700/30 pt-4 space-y-3">
                    {(channelFields[type] || []).map(f => (
                      <Input
                        key={f.key}
                        label={f.label}
                        type={f.type || 'text'}
                        placeholder={f.placeholder}
                        value={channelForm[f.key] || ''}
                        onChange={e => setChannelForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                      />
                    ))}
                    <div className="flex items-center justify-between pt-2">
                      {configured ? (
                        <button
                          onClick={() => handleTestChannel(type)}
                          disabled={testing === type || !isAdmin}
                          className="flex items-center gap-1.5 text-xs border border-slate-700 text-slate-400 hover:text-pw-text px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
                        >
                          <FlaskConical size={12} />
                          {testing === type ? 'Sending…' : 'Send test'}
                        </button>
                      ) : <span />}
                      <button
                        onClick={() => handleSaveChannel(type)}
                        disabled={saving || !isAdmin}
                        className="flex items-center gap-1.5 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white text-sm px-4 py-2 rounded-lg transition-colors"
                      >
                        <Save size={13} />
                        {saving ? 'Saving…' : saved === type ? 'Saved!' : 'Save'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {isAdmin && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium text-slate-400">User Management</h2>
            <button
              onClick={() => setUserModal(true)}
              className="flex items-center gap-1.5 text-xs bg-[#1D9E75] hover:bg-[#0F6E56] text-white rounded-lg px-3 py-1.5 transition-colors"
            >
              <Plus size={12} /> Add User
            </button>
          </div>
          <div className="bg-pw-card border border-slate-700/50 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700/50">
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">Email</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">Name</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">Role</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">2FA</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {users.map((u: any, i: number) => (
                  <tr key={u.id} className={`border-b border-slate-700/30 ${i % 2 !== 0 ? 'bg-slate-900/20' : ''}`}>
                    <td className="px-4 py-3 text-pw-text text-xs font-mono">{u.email}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs">{u.full_name || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded ${u.role === 'admin' ? 'bg-purple-900/30 text-purple-400' : 'bg-slate-700/30 text-slate-400'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs ${u.is_active ? 'text-emerald-400' : 'text-red-400'}`}>
                        {u.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {u.totp_enabled
                        ? <span className="flex items-center gap-1 text-xs text-[#1D9E75]"><ShieldCheck size={11} /> On</span>
                        : <span className="text-xs text-slate-600">Off</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center gap-2 justify-end">
                        <button onClick={() => openEditUser(u)} className="text-slate-500 hover:text-pw-text transition-colors" title="Edit user">
                          <Pencil size={13} />
                        </button>
                        {u.id !== user?.id && (
                          <button
                            onClick={async () => { if (confirm('Delete user?')) { await deleteUser(u.id); showToast('User deleted', 'warning'); load() } }}
                            className="text-slate-500 hover:text-red-400 transition-colors" title="Delete user"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* License */}
      <section className="mt-8">
        <h2 className="text-sm font-medium text-slate-400 mb-4 flex items-center gap-2">
          <Key size={14} />
          License
        </h2>
        <div className="bg-pw-card border border-slate-700/50 rounded-xl p-4">
          {license ? (
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase ${
                    license.tier === 'enterprise' ? 'bg-purple-900/40 text-purple-400 border border-purple-700/40'
                    : license.tier === 'pro' ? 'bg-[#1D9E75]/20 text-[#1D9E75] border border-[#1D9E75]/30'
                    : 'bg-slate-700/50 text-slate-400 border border-slate-600/40'
                  }`}>
                    {license.tier}
                  </span>
                  {license.tier === 'community' && (
                    <span className="text-xs text-slate-500">Free — up to 10 printers</span>
                  )}
                  {license.expires_at && (
                    <span className="text-xs text-slate-500">
                      · Expires {new Date(license.expires_at).toLocaleDateString()}
                    </span>
                  )}
                </div>
                {license.company && (
                  <p className="text-xs text-slate-500">Licensed to: {license.company}</p>
                )}
                {license.tier === 'community' && (
                  <p className="text-xs text-slate-600 mt-1.5">
                    Upgrade to Pro for PDF reports, Slack/Telegram alerts, toner logs, and up to 100 printers.
                  </p>
                )}
              </div>
              {license.tier === 'community' && (
                <a
                  href="https://printpulse.io/pricing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-shrink-0 flex items-center gap-1.5 bg-[#1D9E75] hover:bg-[#0F6E56] text-white text-xs font-medium px-4 py-2 rounded-lg transition-colors"
                >
                  <Zap size={12} />
                  Upgrade
                </a>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Loading license info…</p>
          )}
        </div>
      </section>

      {/* Reports */}
      <section className="mt-8">
        <h2 className="text-sm font-medium text-slate-400 mb-4 flex items-center gap-2">
          <FileText size={14} />
          Reports
        </h2>
        <div className="bg-pw-card border border-slate-700/50 rounded-xl p-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-pw-text">Status Report (PDF)</p>
            <p className="text-xs text-slate-500 mt-1">
              All printers with current status, toner levels, and low-toner alerts — branded with PrintPulse.
            </p>
          </div>
          <button
            onClick={async () => {
              setPdfLoading(true)
              try { await downloadPdfReport() } finally { setPdfLoading(false) }
            }}
            disabled={pdfLoading}
            className="flex-shrink-0 flex items-center gap-1.5 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white text-xs font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <Download size={12} />
            {pdfLoading ? 'Generating…' : 'Download PDF'}
          </button>
        </div>
      </section>

      {/* Audit Log */}
      {isAdmin && (
        <section className="mt-8">
          <h2 className="text-sm font-medium text-slate-400 mb-4 flex items-center gap-2">
            <ClipboardList size={14} />
            Audit Log
          </h2>
          <div className="bg-pw-card border border-slate-700/50 rounded-xl overflow-hidden">
            {auditLogs.length === 0 ? (
              <p className="p-6 text-center text-slate-500 text-sm">No audit events yet</p>
            ) : (
              <div className="divide-y divide-slate-700/30 max-h-80 overflow-y-auto">
                {auditLogs.map(log => (
                  <div key={log.id} className="px-4 py-2.5 flex items-start gap-3">
                    <span className="text-xs font-mono text-slate-600 flex-shrink-0 mt-0.5 w-20 truncate">
                      {log.user_email?.split('@')[0] || '?'}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-pw-text">
                        <span className="text-[#1D9E75] font-medium">{log.action.replace(/_/g, ' ')}</span>
                        {log.resource_name && <> — <span className="text-slate-400">{log.resource_name}</span></>}
                      </p>
                      {log.details && <p className="text-xs text-slate-600 mt-0.5">{log.details}</p>}
                    </div>
                    <span className="text-xs text-slate-600 flex-shrink-0 tabular-nums">
                      {new Date(log.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Edit User Modal — full admin controls */}
      <Modal open={editModal} onClose={() => setEditModal(false)} title={`Edit — ${editingUser?.email}`}>
        <div className="space-y-5">
          {/* Basic info */}
          <div className="space-y-3">
            <Input label="Full name" value={editForm.full_name} onChange={e => setEditForm(f => ({ ...f, full_name: e.target.value }))} placeholder="Jane Smith" />
            <Select label="Role" value={editForm.role} onChange={e => setEditForm(f => ({ ...f, role: e.target.value }))}
              options={[
                { value: 'viewer',     label: 'Viewer' },
                { value: 'operator',   label: 'Operator' },
                { value: 'technician', label: 'Technician' },
                { value: 'admin',      label: 'Admin' },
                ...(user?.role === 'super_admin' ? [{ value: 'super_admin', label: 'Super Admin' }] : []),
              ]} />
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Account status</label>
              <div className="flex gap-3">
                {(['active', 'inactive'] as const).map(s => (
                  <button key={s} onClick={() => setEditForm(f => ({ ...f, is_active: s === 'active' }))}
                    className={`flex-1 py-2 rounded-lg text-xs border transition-colors ${(s === 'active') === editForm.is_active ? 'border-[#1D9E75] bg-[#1D9E75]/10 text-[#1D9E75]' : 'border-slate-700 text-slate-400 hover:text-pw-text'}`}>
                    {s === 'active' ? 'Active' : 'Disabled'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Password reset */}
          <div className="border-t border-slate-700/40 pt-4">
            <p className="text-xs font-medium text-slate-400 mb-2 flex items-center gap-1.5"><KeyRound size={11} /> Reset Password</p>
            <Input label="New password" type="password" value={editForm.password}
              onChange={e => setEditForm(f => ({ ...f, password: e.target.value }))} placeholder="Leave blank to keep current" />
            <p className="text-xs text-slate-600 mt-1">Min 8 chars, uppercase, lowercase, number, special character.</p>
          </div>

          {/* Security actions */}
          <div className="border-t border-slate-700/40 pt-4 space-y-2">
            <p className="text-xs font-medium text-slate-400 mb-3">Security Actions</p>
            <div className="flex gap-2 flex-wrap">
              {(editingUser as any)?.totp_enabled && (
                <button
                  onClick={async () => {
                    if (!confirm(`Reset 2FA for ${editingUser?.email}? They will need to set it up again.`)) return
                    try {
                      await adminReset2FA(editingUser!.id)
                      showToast('2FA has been reset', 'success')
                      setEditModal(false)
                      load()
                    } catch { showToast('Failed to reset 2FA', 'error') }
                  }}
                  className="flex items-center gap-1.5 text-xs border border-yellow-700/50 text-yellow-400 hover:bg-yellow-900/20 px-3 py-2 rounded-lg transition-colors"
                >
                  <ShieldOff size={12} /> Reset 2FA
                </button>
              )}
              <button
                onClick={async () => {
                  if (!confirm(`Unlock account for ${editingUser?.email}?`)) return
                  try {
                    await adminUnlockUser(editingUser!.id)
                    showToast('Account unlocked', 'success')
                    load()
                  } catch { showToast('Failed to unlock account', 'error') }
                }}
                className="flex items-center gap-1.5 text-xs border border-slate-700 text-slate-400 hover:text-pw-text hover:border-slate-500 px-3 py-2 rounded-lg transition-colors"
              >
                <LockOpen size={12} /> Unlock Account
              </button>
            </div>
            <p className="text-xs text-slate-600">Unlock clears failed login attempts and removes any temporary lockout.</p>
          </div>

          {editError && <p className="text-red-400 text-sm">{editError}</p>}

          <div className="flex gap-3 pt-1">
            <button onClick={() => setEditModal(false)} className="flex-1 border border-slate-700 text-slate-400 hover:text-pw-text rounded-lg py-2 text-sm transition-colors">
              Cancel
            </button>
            <button onClick={handleEditUser} className="flex-1 bg-[#1D9E75] hover:bg-[#0F6E56] text-white rounded-lg py-2 text-sm transition-colors">
              Save changes
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Add User">
        <div className="space-y-4">
          <Input label="Email" type="email" value={newUser.email} onChange={e => setNewUser(u => ({ ...u, email: e.target.value }))} />
          <Input label="Full name" value={newUser.full_name} onChange={e => setNewUser(u => ({ ...u, full_name: e.target.value }))} />
          <Input label="Password" type="password" value={newUser.password} onChange={e => setNewUser(u => ({ ...u, password: e.target.value }))} />
          <Select label="Role" value={newUser.role} onChange={e => setNewUser(u => ({ ...u, role: e.target.value }))} options={[
            { value: 'viewer', label: 'Viewer — read-only dashboard' },
            { value: 'operator', label: 'Operator — view & resolve alerts' },
            { value: 'technician', label: 'Technician — manage printers' },
            { value: 'admin', label: 'Admin — manage users & settings' },
            ...(user?.role === 'super_admin' ? [{ value: 'super_admin', label: 'Super Admin — full control' }] : []),
          ]} />
          {userError && <p className="text-red-400 text-sm">{userError}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={() => setUserModal(false)} className="flex-1 border border-slate-700 text-slate-400 rounded-lg py-2 text-sm hover:text-pw-text transition-colors">Cancel</button>
            <button onClick={handleCreateUser} disabled={!newUser.email || !newUser.password} className="flex-1 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white rounded-lg py-2 text-sm transition-colors">
              Create user
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
