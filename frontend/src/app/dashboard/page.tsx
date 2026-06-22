'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import { getDashboard, getEvents, downloadPdfReport } from '@/lib/api'
import { DashboardPrinter, PrinterEvent } from '@/types'
import PrinterCard from '@/components/dashboard/PrinterCard'
import Modal from '@/components/ui/Modal'
import TonerBar from '@/components/ui/TonerBar'
import StatusBadge from '@/components/ui/StatusBadge'
import Link from 'next/link'
import { RefreshCw, Printer, AlertTriangle, WifiOff, CheckCircle, Search, X, Bell, Download, FileText } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

const STARRED_KEY = 'pw_starred_printers'

function loadStarred(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(STARRED_KEY) || '[]')) }
  catch { return new Set() }
}
function saveStarred(s: Set<string>) {
  localStorage.setItem(STARRED_KEY, JSON.stringify([...s]))
}

type Filter = 'all' | 'online' | 'offline' | 'warning' | 'error' | 'hp' | 'canon' | 'epson'

const REFRESH_INTERVAL = 30

function minRealToner(p: DashboardPrinter): number {
  const real = Object.values(p.toner).filter(v => v >= 0)
  return real.length > 0 ? Math.min(...real) : Infinity
}

function sortPrinters(list: DashboardPrinter[]): DashboardPrinter[] {
  return [...list].sort((a, b) => {
    const rank = (p: DashboardPrinter) => {
      if (p.status === 'offline') return 3
      if (p.status === 'warning') return 2
      const min = minRealToner(p)
      return min < Infinity ? 0 : 1
    }
    const ra = rank(a), rb = rank(b)
    if (ra !== rb) return ra - rb
    if (ra === 0) return minRealToner(a) - minRealToner(b)
    return a.name.localeCompare(b.name)
  })
}

export default function DashboardPage() {
  const [printers, setPrinters] = useState<DashboardPrinter[]>([])
  const [loading, setLoading] = useState(true)
  const [lastPoll, setLastPoll] = useState<Date | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<DashboardPrinter | null>(null)
  const [countdown, setCountdown] = useState(REFRESH_INTERVAL)
  const [activeAlerts, setActiveAlerts] = useState<PrinterEvent[]>([])
  const [starred, setStarred] = useState<Set<string>>(new Set())
  const [pdfLoading, setPdfLoading] = useState(false)
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => { setStarred(loadStarred()) }, [])

  const toggleStar = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    setStarred(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      saveStarred(next)
      return next
    })
  }

  const exportCsv = () => {
    const rows = [['Name', 'IP', 'Brand', 'Model', 'Status', 'Black %', 'Cyan %', 'Magenta %', 'Yellow %', 'Last Seen']]
    printers.forEach(p => {
      rows.push([
        p.name, p.ip_address, p.brand, p.model || '',
        p.status,
        String(p.toner.black ?? ''),
        String(p.toner.cyan ?? ''),
        String(p.toner.magenta ?? ''),
        String(p.toner.yellow ?? ''),
        p.last_seen ? new Date(p.last_seen).toLocaleString() : '',
      ])
    })
    const csv = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = `printers_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  }

  const load = useCallback(async () => {
    try {
      const [res, evRes] = await Promise.all([
        getDashboard(),
        getEvents({ severity: 'critical', unresolved_only: true, limit: 20 }).catch(() => ({ data: [] })),
      ])
      setPrinters(res.data)
      setActiveAlerts(evRes.data)
      setLastPoll(new Date())
    } catch {}
    finally {
      setLoading(false)
      setCountdown(REFRESH_INTERVAL)
    }
  }, [])

  // Auto-refresh with countdown
  useEffect(() => {
    load()
    const refreshIv = setInterval(load, REFRESH_INTERVAL * 1000)
    countdownRef.current = setInterval(() => {
      setCountdown(c => (c <= 1 ? REFRESH_INTERVAL : c - 1))
    }, 1000)
    return () => {
      clearInterval(refreshIv)
      if (countdownRef.current) clearInterval(countdownRef.current)
    }
  }, [load])

  const counts = {
    total:   printers.length,
    online:  printers.filter(p => p.status === 'online').length,
    warning: printers.filter(p => p.status === 'warning').length,
    offline: printers.filter(p => p.status === 'offline').length,
  }

  const statCards = [
    { label: 'Total printers', value: counts.total,   icon: Printer,       color: 'text-slate-400', filterKey: 'all'     as Filter },
    { label: 'Online',         value: counts.online,  icon: CheckCircle,   color: 'text-emerald-400', filterKey: 'online'  as Filter },
    { label: 'Warnings',       value: counts.warning, icon: AlertTriangle, color: 'text-amber-400',   filterKey: 'warning' as Filter },
    { label: 'Offline',        value: counts.offline, icon: WifiOff,       color: 'text-red-400',     filterKey: 'offline' as Filter },
  ]

  const filtered = printers.filter(p => {
    const matchFilter = filter === 'all' ? true
      : ['hp', 'canon', 'epson'].includes(filter) ? p.brand.toLowerCase() === filter
      : p.status === filter
    const q = search.toLowerCase()
    const matchSearch = !q || p.name.toLowerCase().includes(q) || p.ip_address.includes(q)
      || (p.model || '').toLowerCase().includes(q) || p.brand.toLowerCase().includes(q)
    return matchFilter && matchSearch
  })

  // Starred printers first, then normal sort
  const sorted = [
    ...sortPrinters(filtered.filter(p => starred.has(p.id))),
    ...sortPrinters(filtered.filter(p => !starred.has(p.id))),
  ]

  const brandFilters: Filter[] = ['hp', 'canon', 'epson']

  return (
    <div className="p-6">
      {/* Active alerts banner */}
      {activeAlerts.length > 0 && (
        <div className="mb-5 flex items-center gap-3 bg-red-900/20 border border-red-700/40 rounded-xl px-4 py-3">
          <Bell size={15} className="text-red-400 flex-shrink-0" />
          <p className="text-sm text-red-300 flex-1">
            <span className="font-semibold">{activeAlerts.length} critical {activeAlerts.length === 1 ? 'alert' : 'alerts'}</span>
            {' '}— {activeAlerts.slice(0, 2).map(e => e.message || e.event_type).join(', ')}
            {activeAlerts.length > 2 ? ` and ${activeAlerts.length - 2} more` : ''}
          </p>
          <Link href="/dashboard/alerts" className="text-xs text-red-400 hover:text-red-300 underline flex-shrink-0">
            View alerts →
          </Link>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-lg font-semibold text-pw-text">Dashboard</h1>
        <div className="flex items-center gap-3">
          {lastPoll && (
            <span className="text-xs text-slate-500 hidden sm:block">
              Updated {formatDistanceToNow(lastPoll, { addSuffix: true })}
            </span>
          )}
          <span className="text-xs text-slate-600 tabular-nums hidden sm:block">↺ {countdown}s</span>
          <button
            onClick={async () => {
              setPdfLoading(true)
              try { await downloadPdfReport() } finally { setPdfLoading(false) }
            }}
            disabled={pdfLoading}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-pw-text border border-slate-700/50 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-50"
          >
            <FileText size={12} className={pdfLoading ? 'animate-pulse' : ''} />
            {pdfLoading ? 'Generating…' : 'PDF Report'}
          </button>
          <button
            onClick={exportCsv}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-pw-text border border-slate-700/50 rounded-lg px-3 py-1.5 transition-colors"
          >
            <Download size={12} />
            Export CSV
          </button>
          <button
            onClick={() => { load() }}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-pw-text border border-slate-700/50 rounded-lg px-3 py-1.5 transition-colors"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Stat cards — clickable filters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {statCards.map(({ label, value, icon: Icon, color, filterKey }) => (
          <button
            key={label}
            onClick={() => setFilter(f => f === filterKey ? 'all' : filterKey)}
            className={`bg-pw-card border rounded-xl p-4 text-left transition-all hover:scale-[1.02] ${
              filter === filterKey && filterKey !== 'all'
                ? 'border-[#1D9E75]/60 ring-1 ring-[#1D9E75]/30'
                : 'border-slate-700/50 hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-slate-500">{label}</p>
              <Icon size={14} className={color} />
            </div>
            <p className={`text-2xl font-semibold ${color}`}>{value}</p>
          </button>
        ))}
      </div>

      {/* Search + brand filters */}
      <div className="flex items-center gap-3 mb-5 flex-wrap">
        {/* Search */}
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, IP, model…"
            className="w-full pl-8 pr-8 py-1.5 text-xs bg-pw-input border border-slate-700/50 rounded-lg text-pw-text placeholder-slate-500 focus:outline-none focus:border-[#1D9E75]/60"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-pw-text">
              <X size={12} />
            </button>
          )}
        </div>

        {/* Status chips */}
        {(['all', 'online', 'warning', 'offline'] as Filter[]).map(key => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-lg text-xs transition-colors border ${
              filter === key
                ? 'bg-[#1D9E75]/20 border-[#1D9E75]/50 text-[#1D9E75]'
                : 'border-slate-700/50 text-slate-400 hover:text-pw-text hover:border-slate-600'
            }`}
          >
            {key === 'all' ? `All (${counts.total})` : key === 'online' ? `Online (${counts.online})` : key === 'warning' ? `Warning (${counts.warning})` : `Offline (${counts.offline})`}
          </button>
        ))}

        {/* Brand chips */}
        {brandFilters.map(key => (
          <button
            key={key}
            onClick={() => setFilter(f => f === key ? 'all' : key)}
            className={`px-3 py-1.5 rounded-lg text-xs transition-colors border uppercase ${
              filter === key
                ? 'bg-[#1D9E75]/20 border-[#1D9E75]/50 text-[#1D9E75]'
                : 'border-slate-700/50 text-slate-400 hover:text-pw-text hover:border-slate-600'
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-500">
          <div className="w-5 h-5 border-2 border-[#1D9E75] border-t-transparent rounded-full animate-spin mr-3" />
          Loading printers...
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-center py-20 text-slate-500">
          <Printer size={32} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">{search ? `No printers match "${search}"` : 'No printers match this filter'}</p>
          {search && (
            <button onClick={() => setSearch('')} className="mt-2 text-xs text-[#1D9E75] hover:underline">
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {sorted.map(p => (
            <PrinterCard
              key={p.id}
              printer={p}
              onClick={() => setSelected(p)}
              starred={starred.has(p.id)}
              onToggleStar={e => toggleStar(e, p.id)}
            />
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <Modal open={!!selected} onClose={() => setSelected(null)} title={selected.name} size="md">
          <div className="space-y-4">
            <div className="flex items-center gap-3 flex-wrap">
              <StatusBadge status={selected.status} />
              <span className="text-xs text-slate-500 font-mono">{selected.ip_address}</span>
              <span className="text-xs text-slate-500 uppercase">
                {selected.brand}{selected.model ? ` · ${selected.model}` : ''}
              </span>
            </div>
            {selected.status_msg && (
              <div className="bg-amber-900/20 border border-amber-700/30 rounded-lg px-3 py-2 text-sm text-amber-300">
                {selected.status_msg}
              </div>
            )}
            {Object.keys(selected.toner).length > 0 && (
              <div>
                <p className="text-xs text-slate-500 uppercase font-medium mb-3">Toner levels</p>
                <div className="space-y-2.5">
                  {Object.entries(selected.toner).map(([cartridge, level]) => (
                    <div key={cartridge}>
                      <TonerBar cartridge={cartridge} level={level} />
                      {selected.predictions[cartridge]?.days_remaining != null && (
                        <p className="text-xs text-slate-600 mt-0.5 pl-5">
                          ~{Math.round(selected.predictions[cartridge].days_remaining!)} days remaining
                          {selected.predictions[cartridge].depletion_date && (
                            <> · depletes {selected.predictions[cartridge].depletion_date}</>
                          )}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {selected.last_seen && (
              <p className="text-xs text-slate-600" title={new Date(selected.last_seen).toLocaleString()}>
                Last checked {formatDistanceToNow(new Date(selected.last_seen), { addSuffix: true })}
              </p>
            )}
            <div className="pt-1">
              <Link
                href={`/dashboard/printers/${selected.id}`}
                className="text-xs text-[#1D9E75] hover:underline"
                onClick={() => setSelected(null)}
              >
                View full details →
              </Link>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
