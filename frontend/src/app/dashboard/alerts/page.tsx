'use client'
import { useState, useEffect, useCallback } from 'react'
import {
  getAlertRules, createAlertRule, toggleAlertRule, deleteAlertRule,
  getEvents, resolveEvent, getAlertLogs, getPrinters
} from '@/lib/api'
import { AlertRule, PrinterEvent, AlertLog, Printer } from '@/types'
import Modal from '@/components/ui/Modal'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import { Plus, Trash2, ToggleLeft, ToggleRight, Bell, CheckCircle2, Clock, History, ShieldAlert } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { formatDistanceToNow } from 'date-fns'
import { useToast } from '@/contexts/ToastContext'

type Tab = 'active' | 'rules' | 'history'

const RULE_TYPES = [
  { value: 'toner_below', label: 'Toner below threshold' },
  { value: 'offline',     label: 'Printer offline' },
  { value: 'error',       label: 'Printer error' },
]

const SEVERITY_STYLE: Record<string, string> = {
  info:     'text-blue-400 bg-blue-900/20 border-blue-700/30',
  warning:  'text-amber-400 bg-amber-900/20 border-amber-700/30',
  critical: 'text-red-400 bg-red-900/20 border-red-700/30',
}

const CHANNEL_ICONS: Record<string, string> = {
  email: '✉', telegram: '✈', slack: '#', webhook: '⚡',
}

export default function AlertsPage() {
  const [tab, setTab] = useState<Tab>('active')
  const [rules, setRules] = useState<AlertRule[]>([])
  const [events, setEvents] = useState<PrinterEvent[]>([])
  const [logs, setLogs] = useState<AlertLog[]>([])
  const [printers, setPrinters] = useState<Printer[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ name: '', rule_type: 'toner_below', threshold: 20, throttle_mins: 60 })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [resolving, setResolving] = useState<number | null>(null)
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'admin'
  const { showToast } = useToast()

  const load = useCallback(async () => {
    const [r, e, l, p] = await Promise.all([
      getAlertRules(),
      getEvents({ limit: 100, unresolved_only: false }),
      getAlertLogs(50).catch(() => ({ data: [] })),
      getPrinters(),
    ])
    setRules(r.data)
    setEvents(e.data)
    setLogs(l.data)
    setPrinters(p.data)
  }, [])

  useEffect(() => { load() }, [load])

  const activeEvents = events.filter(e => !e.resolved_at && (e.severity === 'critical' || e.severity === 'warning'))

  const printerName = (id: string) => printers.find(p => p.id === id)?.name || id.slice(0, 8)

  const handleCreate = async () => {
    setSaving(true); setFormError('')
    try {
      const payload: any = { ...form }
      if (form.rule_type !== 'toner_below') delete payload.threshold
      await createAlertRule(payload)
      setModalOpen(false)
      setForm({ name: '', rule_type: 'toner_below', threshold: 20, throttle_mins: 60 })
      load()
      showToast('Alert rule created', 'success')
    } catch (e: any) {
      setFormError(e.response?.data?.detail || 'Failed to create rule')
    } finally { setSaving(false) }
  }

  const handleToggle = async (rule: AlertRule) => {
    await toggleAlertRule(rule.id)
    showToast(`Rule ${rule.is_active ? 'disabled' : 'enabled'}`, 'info')
    load()
  }

  const handleDeleteRule = async (rule: AlertRule) => {
    if (!confirm(`Delete rule "${rule.name}"?`)) return
    await deleteAlertRule(rule.id)
    showToast('Rule deleted', 'warning')
    load()
  }

  const handleResolve = async (ev: PrinterEvent) => {
    setResolving(ev.id)
    try {
      await resolveEvent(ev.id)
      showToast('Alert resolved', 'success')
      load()
    } catch {
      showToast('Failed to resolve', 'error')
    } finally { setResolving(null) }
  }

  const TabBtn = ({ t, label, count }: { t: Tab; label: string; count?: number }) => (
    <button
      onClick={() => setTab(t)}
      className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
        tab === t
          ? 'border-[#1D9E75] text-[#1D9E75]'
          : 'border-transparent text-slate-500 hover:text-pw-text'
      }`}
    >
      {label}
      {count !== undefined && count > 0 && (
        <span className={`text-xs px-1.5 py-0.5 rounded-full ${tab === t ? 'bg-[#1D9E75]/20 text-[#1D9E75]' : 'bg-slate-700/50 text-slate-400'}`}>
          {count}
        </span>
      )}
    </button>
  )

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-lg font-semibold text-pw-text">Alerts</h1>
        {isAdmin && tab === 'rules' && (
          <button
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-1.5 text-xs bg-[#1D9E75] hover:bg-[#0F6E56] text-white rounded-lg px-3 py-1.5 transition-colors"
          >
            <Plus size={12} />
            New Rule
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-700/50 mb-6 gap-1">
        <TabBtn t="active"  label="Active Alerts" count={activeEvents.length} />
        <TabBtn t="rules"   label="Rules"          count={rules.filter(r => r.is_active).length} />
        <TabBtn t="history" label="Notification Log" />
      </div>

      {/* ── Tab: Active ─────────────────────────────────────── */}
      {tab === 'active' && (
        <div>
          {activeEvents.length === 0 ? (
            <div className="text-center py-20 text-slate-500">
              <CheckCircle2 size={32} className="mx-auto mb-3 text-emerald-500/50" />
              <p className="font-medium text-pw-text">All clear</p>
              <p className="text-sm mt-1">No unresolved alerts at this time</p>
            </div>
          ) : (
            <div className="space-y-2">
              {activeEvents.map(ev => (
                <div key={ev.id} className="bg-pw-card border border-slate-700/50 rounded-xl px-4 py-3 flex items-start gap-3">
                  <span className={`text-xs px-2 py-0.5 rounded border flex-shrink-0 mt-0.5 capitalize ${SEVERITY_STYLE[ev.severity] || SEVERITY_STYLE.info}`}>
                    {ev.severity}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-pw-text">{printerName(ev.printer_id)}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{ev.message || ev.event_type}</p>
                    <p className="text-xs text-slate-600 mt-1 flex items-center gap-1">
                      <Clock size={10} />
                      {formatDistanceToNow(new Date(ev.occurred_at), { addSuffix: true })}
                    </p>
                  </div>
                  <button
                    onClick={() => handleResolve(ev)}
                    disabled={resolving === ev.id}
                    className="flex-shrink-0 text-xs flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-700/40 text-emerald-400 hover:bg-emerald-900/20 transition-colors disabled:opacity-50"
                  >
                    <CheckCircle2 size={11} />
                    {resolving === ev.id ? 'Resolving…' : 'Resolve'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Recent resolved */}
          {events.filter(e => e.resolved_at).length > 0 && (
            <div className="mt-8">
              <p className="text-xs text-slate-500 uppercase font-medium mb-3">Recently resolved</p>
              <div className="bg-pw-card border border-slate-700/50 rounded-xl divide-y divide-slate-700/30 overflow-hidden">
                {events.filter(e => e.resolved_at).slice(0, 10).map(ev => (
                  <div key={ev.id} className="px-4 py-2.5 flex items-center gap-3 opacity-60">
                    <CheckCircle2 size={13} className="text-emerald-500 flex-shrink-0" />
                    <span className="text-xs text-slate-400 flex-1 truncate">{ev.message || ev.event_type}</span>
                    <span className="text-xs text-slate-600">{formatDistanceToNow(new Date(ev.occurred_at), { addSuffix: true })}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Tab: Rules ──────────────────────────────────────── */}
      {tab === 'rules' && (
        <div className="space-y-2">
          {rules.length === 0 ? (
            <div className="bg-pw-card border border-slate-700/50 rounded-xl p-10 text-center text-slate-500">
              <ShieldAlert size={28} className="mx-auto mb-2 opacity-30" />
              <p className="text-sm">No alert rules configured</p>
              {isAdmin && (
                <button onClick={() => setModalOpen(true)} className="mt-3 text-xs text-[#1D9E75] hover:underline">
                  Create your first rule →
                </button>
              )}
            </div>
          ) : rules.map(rule => (
            <div
              key={rule.id}
              className={`bg-pw-card border border-slate-700/50 rounded-xl p-4 flex items-center gap-3 transition-opacity ${!rule.is_active ? 'opacity-50' : ''}`}
            >
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${rule.is_active ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-pw-text">{rule.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {RULE_TYPES.find(t => t.value === rule.rule_type)?.label || rule.rule_type}
                  {rule.threshold != null && ` · threshold ${rule.threshold}%`}
                  {' · '}throttle {rule.throttle_mins} min
                  {rule.channels?.length > 0 && ` · ${rule.channels.map((c: any) => CHANNEL_ICONS[c] || c).join(' ')}`}
                </p>
              </div>
              {isAdmin && (
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button onClick={() => handleToggle(rule)} className="text-slate-500 hover:text-pw-text transition-colors" title={rule.is_active ? 'Disable' : 'Enable'}>
                    {rule.is_active ? <ToggleRight size={18} className="text-[#1D9E75]" /> : <ToggleLeft size={18} />}
                  </button>
                  <button onClick={() => handleDeleteRule(rule)} className="text-slate-500 hover:text-red-400 transition-colors" title="Delete">
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Tab: History ────────────────────────────────────── */}
      {tab === 'history' && (
        <div>
          {logs.length === 0 ? (
            <div className="text-center py-20 text-slate-500">
              <History size={28} className="mx-auto mb-2 opacity-30" />
              <p className="text-sm">No notifications sent yet</p>
              <p className="text-xs mt-1 text-slate-600">Notifications appear here when alert rules trigger</p>
            </div>
          ) : (
            <div className="bg-pw-card border border-slate-700/50 rounded-xl divide-y divide-slate-700/30 overflow-hidden">
              {logs.map(log => (
                <div key={log.id} className="px-4 py-3 flex items-center gap-3">
                  <span className="text-lg flex-shrink-0" title={log.channel}>{CHANNEL_ICONS[log.channel] || '📢'}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-pw-text">{log.printer_name || 'Unknown printer'}</p>
                    <p className="text-xs text-slate-500">{log.rule_name || 'Unknown rule'} · {log.channel}</p>
                  </div>
                  <span className="text-xs text-slate-600 flex-shrink-0">
                    {formatDistanceToNow(new Date(log.sent_at), { addSuffix: true })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Rule Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Alert Rule">
        <div className="space-y-4">
          <Input label="Rule name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Low toner warning" required />
          <Select label="Trigger" value={form.rule_type} onChange={e => setForm(f => ({ ...f, rule_type: e.target.value }))} options={RULE_TYPES} />
          {form.rule_type === 'toner_below' && (
            <Input label="Threshold (%)" type="number" value={form.threshold} onChange={e => setForm(f => ({ ...f, threshold: parseInt(e.target.value) || 20 }))} min={1} max={100} />
          )}
          <Input label="Throttle (minutes between re-notifications)" type="number" value={form.throttle_mins} onChange={e => setForm(f => ({ ...f, throttle_mins: parseInt(e.target.value) || 60 }))} min={1} />
          <p className="text-xs text-slate-500">Notifications are sent via channels configured in Settings.</p>
          {formError && <p className="text-red-400 text-sm">{formError}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="flex-1 border border-slate-700 text-slate-400 rounded-lg py-2 text-sm hover:text-pw-text transition-colors">Cancel</button>
            <button onClick={handleCreate} disabled={saving || !form.name} className="flex-1 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white rounded-lg py-2 text-sm transition-colors">
              {saving ? 'Creating…' : 'Create rule'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
