'use client'
import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  getPrinter, getGroups, pingPrinter, snmpCheckPrinter,
  forcePollPrinter, getTonerHistory, getPredictions, getEvents,
  getTonerReplacements, addTonerReplacement, updatePrinter
} from '@/lib/api'
import { Printer, PrinterGroup, TonerReading, PrinterEvent, TonerReplacement } from '@/types'
import TonerBar from '@/components/ui/TonerBar'
import StatusBadge from '@/components/ui/StatusBadge'
import Modal from '@/components/ui/Modal'
import { useAuthStore } from '@/store/auth'
import { useToast } from '@/contexts/ToastContext'
import {
  ArrowLeft, Wifi, Server, RefreshCw, Clock, CheckCircle2,
  XCircle, Globe, Loader2, Activity, Droplets, FileText, AlertTriangle, Plus, Pencil, Save, X
} from 'lucide-react'
import { formatDistanceToNow, format } from 'date-fns'
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, ReferenceLine
} from 'recharts'
import Link from 'next/link'

const CARTRIDGE_COLORS: Record<string, string> = {
  black: '#9ca3af', cyan: '#38bdf8', magenta: '#f472b6', yellow: '#facc15',
}
const SEVERITY_STYLE: Record<string, string> = {
  info: 'text-blue-400 bg-blue-900/20 border-blue-700/30',
  warning: 'text-amber-400 bg-amber-900/20 border-amber-700/30',
  critical: 'text-red-400 bg-red-900/20 border-red-700/30',
}

export default function PrinterDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuthStore()
  const { showToast } = useToast()
  const isAdmin = user?.role === 'admin'

  const [printer, setPrinter] = useState<Printer | null>(null)
  const [groups, setGroups] = useState<PrinterGroup[]>([])
  const [readings, setReadings] = useState<TonerReading[]>([])
  const [predictions, setPredictions] = useState<any[]>([])
  const [events, setEvents] = useState<PrinterEvent[]>([])
  const [loading, setLoading] = useState(true)

  const [replacements, setReplacements] = useState<TonerReplacement[]>([])
  const [replModal, setReplModal] = useState(false)
  const [replCartridge, setReplCartridge] = useState('black')
  const [replNotes, setReplNotes] = useState('')
  const [replSaving, setReplSaving] = useState(false)

  const [editingNotes, setEditingNotes] = useState(false)
  const [notesValue, setNotesValue] = useState('')
  const [editingThreshold, setEditingThreshold] = useState(false)
  const [thresholdValue, setThresholdValue] = useState('')

  const [pingModal, setPingModal] = useState(false)
  const [snmpModal, setSnmpModal] = useState(false)
  const [pingLoading, setPingLoading] = useState(false)
  const [snmpLoading, setSnmpLoading] = useState(false)
  const [pingResult, setPingResult] = useState<any>(null)
  const [snmpResult, setSnmpResult] = useState<any>(null)
  const [polling, setPolling] = useState(false)

  const [gridColor, setGridColor] = useState('#374151')

  useEffect(() => {
    const root = document.documentElement
    const update = () => {
      const style = getComputedStyle(root)
      setGridColor(style.getPropertyValue('--pw-grid').trim() || '#374151')
    }
    update()
    const obs = new MutationObserver(update)
    obs.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])

  const load = useCallback(async () => {
    try {
      const [p, g, h, pred, ev, repl] = await Promise.all([
        getPrinter(id),
        getGroups(),
        getTonerHistory(id, 168),
        getPredictions(id),
        getEvents({ printer_id: id, limit: 20 }),
        getTonerReplacements(id).catch(() => ({ data: [] })),
      ])
      setPrinter(p.data)
      setGroups(g.data)
      setReadings(h.data)
      setPredictions(pred.data)
      setEvents(ev.data)
      setReplacements(repl.data)
      setNotesValue(p.data.notes || '')
      setThresholdValue(p.data.alert_threshold != null ? String(p.data.alert_threshold) : '')
    } catch { router.push('/dashboard/printers') }
    finally { setLoading(false) }
  }, [id, router])

  useEffect(() => { load() }, [load])

  const handlePing = async () => {
    setPingModal(true); setPingLoading(true); setPingResult(null)
    try {
      const res = await pingPrinter(id)
      setPingResult(res.data)
    } catch {
      setPingResult({ reachable: false, latency_ms: null, port: null, tried_ports: [9100, 80, 443] })
    } finally { setPingLoading(false) }
  }

  const handleSnmp = async () => {
    setSnmpModal(true); setSnmpLoading(true); setSnmpResult(null)
    try {
      const res = await snmpCheckPrinter(id)
      setSnmpResult(res.data)
    } catch {
      setSnmpResult({ working: false, status: 'error', snmp_desc: '—' })
    } finally { setSnmpLoading(false) }
  }

  const handleSaveNotes = async () => {
    try {
      await updatePrinter(id, { notes: notesValue || null })
      setPrinter(prev => prev ? { ...prev, notes: notesValue || null } : prev)
      setEditingNotes(false)
      showToast('Notes saved', 'success')
    } catch { showToast('Failed to save notes', 'error') }
  }

  const handleSaveThreshold = async () => {
    const val = thresholdValue ? parseInt(thresholdValue) : null
    if (val !== null && (isNaN(val) || val < 1 || val > 99)) {
      showToast('Threshold must be 1–99', 'error'); return
    }
    try {
      await updatePrinter(id, { alert_threshold: val })
      setPrinter(prev => prev ? { ...prev, alert_threshold: val } : prev)
      setEditingThreshold(false)
      showToast('Threshold saved', 'success')
    } catch { showToast('Failed to save threshold', 'error') }
  }

  const handleAddReplacement = async () => {
    setReplSaving(true)
    try {
      await addTonerReplacement(id, { cartridge: replCartridge, notes: replNotes || undefined })
      showToast('Replacement logged', 'success')
      setReplModal(false); setReplNotes('')
      const repl = await getTonerReplacements(id)
      setReplacements(repl.data)
    } catch { showToast('Failed to log replacement', 'error') }
    finally { setReplSaving(false) }
  }

  const handleForcePoll = async () => {
    if (!isAdmin) return
    setPolling(true)
    try {
      const res = await forcePollPrinter(id)
      if (res.data.success) {
        showToast(`Poll complete — status: ${res.data.status}`, 'success')
        load()
      } else {
        showToast('Poll failed: ' + (res.data.error || 'unknown error'), 'error')
      }
    } catch {
      showToast('Force poll failed', 'error')
    } finally { setPolling(false) }
  }

  const chartData = (() => {
    const map = new Map<string, Record<string, number>>()
    readings.forEach(r => {
      const key = format(new Date(r.recorded_at), 'MM/dd HH:mm')
      if (!map.has(key)) map.set(key, {})
      map.get(key)![r.cartridge] = r.level_pct
    })
    return Array.from(map.entries()).map(([time, vals]) => ({ time, ...vals }))
  })()
  const cartridges = [...new Set(readings.map(r => r.cartridge))]

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32 text-slate-500">
        <div className="w-5 h-5 border-2 border-[#1D9E75] border-t-transparent rounded-full animate-spin mr-3" />
        Loading…
      </div>
    )
  }
  if (!printer) return null

  const group = groups.find(g => g.id === printer.group_id)
  const snmpLabel = printer.snmp_version === 3
    ? `v3 · ${printer.snmp_v3_username || '—'}`
    : `v${printer.snmp_version}c · ${printer.snmp_community}`

  return (
    <div className="p-6 max-w-5xl">
      {/* Back + header */}
      <div className="flex items-start gap-4 mb-6">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1 text-xs text-slate-500 hover:text-pw-text transition-colors mt-1 flex-shrink-0"
        >
          <ArrowLeft size={14} />
          Back
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-lg font-semibold text-pw-text">{printer.name}</h1>
          </div>
          <p className="text-xs text-slate-500 font-mono mt-0.5">
            {printer.ip_address}
            {printer.model && <> · {printer.model}</>}
            {group && <> · {group.name}</>}
          </p>
        </div>
        {/* Quick actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={handlePing}
            className="flex items-center gap-1.5 text-xs border border-slate-700/50 text-slate-400 hover:text-pw-text px-3 py-1.5 rounded-lg transition-colors"
          >
            <Wifi size={12} /> Ping
          </button>
          <button
            onClick={handleSnmp}
            className="flex items-center gap-1.5 text-xs border border-slate-700/50 text-slate-400 hover:text-pw-text px-3 py-1.5 rounded-lg transition-colors"
          >
            <Server size={12} /> SNMP Check
          </button>
          {isAdmin && (
            <button
              onClick={handleForcePoll}
              disabled={polling}
              className="flex items-center gap-1.5 text-xs bg-[#1D9E75]/10 border border-[#1D9E75]/40 text-[#1D9E75] hover:bg-[#1D9E75]/20 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
            >
              <RefreshCw size={12} className={polling ? 'animate-spin' : ''} />
              {polling ? 'Polling…' : 'Force Poll'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Left: Info + Toner */}
        <div className="lg:col-span-1 space-y-4">
          {/* Info card */}
          <div className="bg-pw-card border border-slate-700/50 rounded-xl p-4 space-y-3">
            <p className="text-xs text-slate-500 uppercase font-medium">Device info</p>
            <InfoRow label="Brand">{printer.brand.toUpperCase()}</InfoRow>
            <InfoRow label="Model">{printer.model || '—'}</InfoRow>
            <InfoRow label="SNMP">{snmpLabel}</InfoRow>
            <InfoRow label="Poll interval">{printer.poll_interval}s</InfoRow>
            {printer.page_count > 0 && (
              <InfoRow label="Total pages">
                <span title={printer.page_count_updated_at ? `Updated ${formatDistanceToNow(new Date(printer.page_count_updated_at), { addSuffix: true })}` : ''}>
                  {printer.page_count.toLocaleString()}
                </span>
              </InfoRow>
            )}
            {printer.last_seen && (
              <InfoRow label="Last seen">
                <span title={new Date(printer.last_seen).toLocaleString()}>
                  {formatDistanceToNow(new Date(printer.last_seen), { addSuffix: true })}
                </span>
              </InfoRow>
            )}
            <InfoRow label="Group">{group?.name || '—'}</InfoRow>

            {/* Alert threshold */}
            <div className="pt-1 border-t border-slate-700/30">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 flex items-center gap-1"><AlertTriangle size={10} />Alert threshold</span>
                {isAdmin && !editingThreshold && (
                  <button onClick={() => setEditingThreshold(true)} className="text-slate-600 hover:text-pw-text transition-colors">
                    <Pencil size={11} />
                  </button>
                )}
              </div>
              {editingThreshold ? (
                <div className="flex items-center gap-1.5 mt-1">
                  <input
                    type="number" min="1" max="99"
                    value={thresholdValue}
                    onChange={e => setThresholdValue(e.target.value)}
                    placeholder="20"
                    className="flex-1 px-2 py-1 text-xs bg-pw-input border border-slate-700 rounded text-pw-text focus:outline-none focus:border-[#1D9E75]/60 w-16"
                  />
                  <span className="text-xs text-slate-500">%</span>
                  <button onClick={handleSaveThreshold} className="text-[#1D9E75] hover:text-[#0F6E56]"><Save size={12} /></button>
                  <button onClick={() => { setEditingThreshold(false); setThresholdValue(printer.alert_threshold != null ? String(printer.alert_threshold) : '') }} className="text-slate-500 hover:text-pw-text"><X size={12} /></button>
                </div>
              ) : (
                <p className="text-xs text-pw-text mt-1">
                  {printer.alert_threshold != null ? `${printer.alert_threshold}% (custom)` : '20% (global default)'}
                </p>
              )}
            </div>

            {/* Notes */}
            <div className="pt-1 border-t border-slate-700/30">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 flex items-center gap-1"><FileText size={10} />Notes</span>
                {isAdmin && !editingNotes && (
                  <button onClick={() => setEditingNotes(true)} className="text-slate-600 hover:text-pw-text transition-colors">
                    <Pencil size={11} />
                  </button>
                )}
              </div>
              {editingNotes ? (
                <div className="mt-1 space-y-1.5">
                  <textarea
                    value={notesValue}
                    onChange={e => setNotesValue(e.target.value)}
                    placeholder="Location, contact, rack number…"
                    rows={3}
                    className="w-full px-2 py-1.5 text-xs bg-pw-input border border-slate-700 rounded text-pw-text placeholder-slate-600 focus:outline-none focus:border-[#1D9E75]/60 resize-none"
                  />
                  <div className="flex gap-1.5">
                    <button onClick={handleSaveNotes} className="flex items-center gap-1 text-xs bg-[#1D9E75] text-white px-2 py-1 rounded transition-colors hover:bg-[#0F6E56]"><Save size={10} />Save</button>
                    <button onClick={() => { setEditingNotes(false); setNotesValue(printer.notes || '') }} className="text-xs text-slate-500 hover:text-pw-text px-2 py-1">Cancel</button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 mt-1 whitespace-pre-wrap">{printer.notes || <span className="text-slate-600 italic">No notes</span>}</p>
              )}
            </div>

            <div className="pt-1">
              <Link href="/dashboard/printers" className="text-xs text-slate-500 hover:text-[#1D9E75] transition-colors">
                ← All printers
              </Link>
            </div>
          </div>

          {/* Toner levels */}
          <div className="bg-pw-card border border-slate-700/50 rounded-xl p-4">
            <p className="text-xs text-slate-500 uppercase font-medium mb-3">Toner levels</p>
            {predictions.length === 0 && readings.length === 0 ? (
              <p className="text-xs text-slate-600">No toner data available</p>
            ) : (
              <div className="space-y-3">
                {predictions.map((pred: any) => (
                  <div key={pred.cartridge}>
                    <TonerBar cartridge={pred.cartridge} level={pred.current_level ?? -1} />
                    {pred.days_remaining != null && (
                      <p className="text-xs text-slate-600 mt-0.5 pl-5">
                        ~{Math.round(pred.days_remaining)} days
                        {pred.daily_usage_pct != null && (
                          <span className="text-slate-600"> · {pred.daily_usage_pct.toFixed(1)}%/day</span>
                        )}
                      </p>
                    )}
                  </div>
                ))}
                {predictions.length === 0 && cartridges.map(c => {
                  const latest = readings.filter(r => r.cartridge === c).at(-1)
                  return latest ? (
                    <TonerBar key={c} cartridge={c} level={latest.level_pct} />
                  ) : null
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Chart */}
        <div className="lg:col-span-2">
          <div className="bg-pw-card border border-slate-700/50 rounded-xl p-4 h-full">
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs text-slate-500 uppercase font-medium">Toner trend — 7 days</p>
              <Link
                href={`/dashboard/analytics?printer=${id}`}
                className="text-xs text-[#1D9E75] hover:underline"
              >
                Full analytics →
              </Link>
            </div>
            {chartData.length < 2 ? (
              <div className="flex items-center justify-center h-48 text-slate-500 text-sm">
                <Activity size={20} className="mr-2 opacity-40" />
                Not enough data yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="time" tick={{ fill: '#6b7280', fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis domain={[0, 100]} tick={{ fill: '#6b7280', fontSize: 10 }} unit="%" />
                  <ReferenceLine y={20} stroke="#f59e0b" strokeDasharray="4 2" strokeWidth={1} label={{ value: '20%', fill: '#f59e0b', fontSize: 10 }} />
                  <Tooltip contentStyle={{ background: 'var(--pw-card)', border: '1px solid #374151', borderRadius: 8, fontSize: 11 }} />
                  {cartridges.map(c => (
                    <Line key={c} type="monotone" dataKey={c} stroke={CARTRIDGE_COLORS[c] || '#6b7280'} dot={false} strokeWidth={2} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Event history */}
      <div className="bg-pw-card border border-slate-700/50 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-700/30">
          <p className="text-xs text-slate-500 uppercase font-medium">Event history</p>
        </div>
        {events.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">No events recorded</div>
        ) : (
          <div className="divide-y divide-slate-700/30 max-h-72 overflow-y-auto">
            {events.map(ev => (
              <div key={ev.id} className="px-4 py-3 flex items-start gap-3">
                <span className={`text-xs px-1.5 py-0.5 rounded border flex-shrink-0 mt-0.5 capitalize ${SEVERITY_STYLE[ev.severity] || SEVERITY_STYLE.info}`}>
                  {ev.severity}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-pw-text">{ev.message || ev.event_type}</p>
                  <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1">
                    <Clock size={10} />
                    {formatDistanceToNow(new Date(ev.occurred_at), { addSuffix: true })}
                    {ev.resolved_at && <span className="text-emerald-500 ml-2">· resolved</span>}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Toner replacement log */}
      <div className="bg-pw-card border border-slate-700/50 rounded-xl overflow-hidden mt-6">
        <div className="px-4 py-3 border-b border-slate-700/30 flex items-center justify-between">
          <p className="text-xs text-slate-500 uppercase font-medium flex items-center gap-2">
            <Droplets size={12} />
            Toner replacement log
          </p>
          <button
            onClick={() => { setReplModal(true); setReplNotes('') }}
            className="flex items-center gap-1 text-xs bg-[#1D9E75]/10 border border-[#1D9E75]/30 text-[#1D9E75] hover:bg-[#1D9E75]/20 px-2.5 py-1 rounded-lg transition-colors"
          >
            <Plus size={11} /> Log replacement
          </button>
        </div>
        {replacements.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">No replacements logged yet</div>
        ) : (
          <div className="divide-y divide-slate-700/30 max-h-60 overflow-y-auto">
            {replacements.map(r => (
              <div key={r.id} className="px-4 py-3 flex items-start gap-3">
                <span className={`text-xs px-1.5 py-0.5 rounded border flex-shrink-0 mt-0.5 capitalize ${
                  r.cartridge === 'black' ? 'bg-slate-700/30 text-slate-300 border-slate-600/50'
                  : r.cartridge === 'cyan' ? 'bg-sky-900/20 text-sky-400 border-sky-700/30'
                  : r.cartridge === 'magenta' ? 'bg-pink-900/20 text-pink-400 border-pink-700/30'
                  : 'bg-yellow-900/20 text-yellow-400 border-yellow-700/30'
                }`}>
                  {r.cartridge}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-pw-text">{r.notes || 'Cartridge replaced'}</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    by {r.replaced_by || 'unknown'} · {formatDistanceToNow(new Date(r.replaced_at), { addSuffix: true })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Replacement modal */}
      <Modal open={replModal} onClose={() => setReplModal(false)} title="Log Toner Replacement" size="sm">
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Cartridge</label>
            <div className="flex gap-2 flex-wrap">
              {['black', 'cyan', 'magenta', 'yellow'].map(c => (
                <button
                  key={c}
                  onClick={() => setReplCartridge(c)}
                  className={`px-3 py-1.5 rounded-lg text-xs border capitalize transition-colors ${
                    replCartridge === c
                      ? 'border-[#1D9E75] bg-[#1D9E75]/10 text-[#1D9E75]'
                      : 'border-slate-700 text-slate-400 hover:text-pw-text'
                  }`}
                >{c}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Notes (optional)</label>
            <textarea
              value={replNotes}
              onChange={e => setReplNotes(e.target.value)}
              placeholder="Supplier, batch number, reason…"
              rows={2}
              className="w-full px-3 py-2 text-xs bg-pw-input border border-slate-700/50 rounded-lg text-pw-text placeholder-slate-600 focus:outline-none focus:border-[#1D9E75]/60 resize-none"
            />
          </div>
          <div className="flex gap-3 pt-1">
            <button onClick={() => setReplModal(false)} className="flex-1 border border-slate-700 text-slate-400 hover:text-pw-text rounded-lg py-2 text-sm transition-colors">Cancel</button>
            <button
              onClick={handleAddReplacement}
              disabled={replSaving}
              className="flex-1 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white rounded-lg py-2 text-sm transition-colors"
            >
              {replSaving ? 'Saving…' : 'Log replacement'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Ping modal */}
      <Modal open={pingModal} onClose={() => setPingModal(false)} title={`Ping — ${printer.name}`} size="sm">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Globe size={12} /><span className="font-mono">{printer.ip_address}</span>
          </div>
          {pingLoading ? (
            <div className="flex items-center gap-2 py-4 text-slate-400 text-sm">
              <Loader2 size={16} className="animate-spin text-[#1D9E75]" />
              Pinging…
            </div>
          ) : pingResult && (
            <div className="space-y-3">
              <div className={`flex items-center gap-2 text-sm font-medium ${pingResult.reachable ? 'text-emerald-400' : 'text-red-400'}`}>
                {pingResult.reachable ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                {pingResult.reachable ? 'Device reachable' : 'Device unreachable'}
              </div>
              {pingResult.reachable && (
                <div className="bg-pw-base rounded-lg p-3 space-y-2 text-xs">
                  <Row label="Latency"><span className="text-emerald-400">{pingResult.latency_ms ?? '< 1'} ms</span></Row>
                  <Row label="Port">{pingResult.port_name || pingResult.port}</Row>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* SNMP modal */}
      <Modal open={snmpModal} onClose={() => setSnmpModal(false)} title={`SNMP — ${printer.name}`} size="sm">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Globe size={12} /><span className="font-mono">{printer.ip_address}</span>
          </div>
          {snmpLoading ? (
            <div className="flex items-center gap-2 py-4 text-slate-400 text-sm">
              <Loader2 size={16} className="animate-spin text-[#1D9E75]" />
              Querying SNMP…
            </div>
          ) : snmpResult && (
            <div className="space-y-3">
              <div className={`flex items-center gap-2 text-sm font-medium ${snmpResult.working ? 'text-emerald-400' : 'text-red-400'}`}>
                {snmpResult.working ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                {snmpResult.working ? 'SNMP responding' : 'SNMP not responding'}
              </div>
              <div className="bg-pw-base rounded-lg p-3 space-y-2 text-xs">
                <Row label="Protocol">{snmpResult.snmp_desc}</Row>
                {snmpResult.working && (
                  <Row label="Status">
                    <span className={snmpResult.status === 'online' ? 'text-emerald-400' : 'text-amber-400'}>
                      {snmpResult.status}
                    </span>
                  </Row>
                )}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  )
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-slate-500">{label}</span>
      <span className="text-pw-text text-right">{children}</span>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-slate-500">{label}</span>
      <span className="text-pw-text font-mono text-right">{children}</span>
    </div>
  )
}
