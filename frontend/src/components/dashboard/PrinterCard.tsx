'use client'
import { useState } from 'react'
import { DashboardPrinter } from '@/types'
import StatusBadge from '@/components/ui/StatusBadge'
import TonerBar from '@/components/ui/TonerBar'
import Modal from '@/components/ui/Modal'
import { pingPrinter, snmpCheckPrinter } from '@/lib/api'
import { formatDistanceToNow } from 'date-fns'
import { Wifi, Server, Loader2, CheckCircle2, XCircle, Clock, Globe, Star } from 'lucide-react'

interface Props {
  printer: DashboardPrinter
  onClick: () => void
  starred?: boolean
  onToggleStar?: (e: React.MouseEvent) => void
}

type DiagType = 'ping' | 'snmp' | null

interface PingResult {
  reachable: boolean; latency_ms: number | null
  port: number | null; port_name: string | null; tried_ports: number[]
}
interface SnmpResult {
  working: boolean; status: string; ip: string
  snmp_version: number; snmp_desc: string
  community: string | null; v3_username: string | null
}

export default function PrinterCard({ printer, onClick, starred = false, onToggleStar }: Props) {
  const tonerEntries = Object.entries(printer.toner)

  const [diagType, setDiagType] = useState<DiagType>(null)
  const [diagLoading, setDiagLoading] = useState(false)
  const [pingResult, setPingResult] = useState<PingResult | null>(null)
  const [snmpResult, setSnmpResult] = useState<SnmpResult | null>(null)

  const closeDiag = () => { setDiagType(null); setPingResult(null); setSnmpResult(null) }

  const handlePing = async (e: React.MouseEvent) => {
    e.stopPropagation()
    setDiagType('ping')
    setDiagLoading(true)
    setPingResult(null)
    try {
      const res = await pingPrinter(printer.id)
      setPingResult(res.data)
    } catch {
      setPingResult({ reachable: false, latency_ms: null, port: null, port_name: null, tried_ports: [9100, 80, 443] })
    } finally { setDiagLoading(false) }
  }

  const handleSnmp = async (e: React.MouseEvent) => {
    e.stopPropagation()
    setDiagType('snmp')
    setDiagLoading(true)
    setSnmpResult(null)
    try {
      const res = await snmpCheckPrinter(printer.id)
      setSnmpResult(res.data)
    } catch {
      setSnmpResult({ working: false, status: 'error', ip: printer.ip_address, snmp_version: 2, snmp_desc: '—', community: null, v3_username: null })
    } finally { setDiagLoading(false) }
  }

  const borderColor = {
    online: 'border-l-emerald-500', offline: 'border-l-red-500',
    warning: 'border-l-amber-500', error: 'border-l-red-500', unknown: 'border-l-slate-600'
  }[printer.status] || 'border-l-slate-600'

  return (
    <>
      <div
        onClick={onClick}
        className={`bg-pw-card border border-slate-700/50 border-l-2 ${borderColor} rounded-xl p-4 cursor-pointer hover:border-slate-600 hover:bg-pw-hover transition-all`}
      >
        <div className="flex items-start justify-between mb-2">
          <div className="flex-1 min-w-0 mr-2">
            <p className="text-sm font-medium text-pw-text truncate">{printer.name}</p>
            <p className="text-xs text-slate-500 font-mono mt-0.5">{printer.ip_address}</p>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {onToggleStar && (
              <button
                onClick={onToggleStar}
                title={starred ? 'Unstar' : 'Star this printer'}
                className="text-slate-600 hover:text-amber-400 transition-colors"
              >
                <Star size={13} className={starred ? 'fill-amber-400 text-amber-400' : ''} />
              </button>
            )}
            <StatusBadge status={printer.status} />
          </div>
        </div>

        <div className="flex items-center gap-1.5 mb-3">
          <span className="text-xs text-slate-600 uppercase font-medium">{printer.brand}</span>
          {printer.model && <span className="text-xs text-slate-600">· {printer.model}</span>}
        </div>

        {tonerEntries.length > 0 ? (
          <div className="space-y-1.5">
            {printer.status === 'offline' && (
              <p className="text-xs text-slate-600 mb-1">Last known levels</p>
            )}
            {tonerEntries.map(([cartridge, level]) => (
              <TonerBar key={cartridge} cartridge={cartridge} level={level} />
            ))}
          </div>
        ) : printer.status === 'offline' ? (
          <div className="text-xs text-slate-600 py-2">No data — device offline</div>
        ) : (
          <div className="text-xs text-slate-600 py-2">No toner data</div>
        )}

        {printer.last_seen && (
          <p className={`text-xs mt-3 ${printer.status === 'offline' ? 'text-red-500/70' : 'text-slate-600'}`}>
            {printer.status === 'offline'
              ? `Offline for ${formatDistanceToNow(new Date(printer.last_seen))}`
              : `Seen ${formatDistanceToNow(new Date(printer.last_seen), { addSuffix: true })}`
            }
          </p>
        )}

        {/* Ping / SNMP buttons */}
        <div
          className="flex items-center gap-3 mt-3 pt-2.5 border-t border-slate-700/30"
          onClick={e => e.stopPropagation()}
        >
          <button
            onClick={handlePing}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-pw-text transition-colors"
            title="Ping device"
          >
            <Wifi size={11} />
            Ping
          </button>
          <button
            onClick={handleSnmp}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-pw-text transition-colors"
            title="Test SNMP"
          >
            <Server size={11} />
            SNMP
          </button>
        </div>
      </div>

      {/* ── Ping modal ────────────────────────────────────── */}
      <Modal
        open={diagType === 'ping'}
        onClose={closeDiag}
        title={`Ping — ${printer.name}`}
        size="sm"
      >
        <div className="space-y-4">
          {/* Target info */}
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Globe size={12} />
            <span className="font-mono">{printer.ip_address}</span>
          </div>

          {diagLoading ? (
            <div className="flex items-center gap-2 py-4 text-slate-400 text-sm">
              <Loader2 size={16} className="animate-spin text-[#1D9E75]" />
              Pinging {printer.ip_address}…
            </div>
          ) : pingResult ? (
            <div className="space-y-3">
              {/* Status */}
              <div className={`flex items-center gap-2 text-sm font-medium ${pingResult.reachable ? 'text-emerald-400' : 'text-red-400'}`}>
                {pingResult.reachable
                  ? <CheckCircle2 size={16} />
                  : <XCircle size={16} />}
                {pingResult.reachable ? 'Device reachable' : 'Device unreachable'}
              </div>

              {pingResult.reachable && (
                <div className="bg-pw-base rounded-lg p-3 space-y-2 text-xs">
                  <Row label="Latency">
                    <span className="flex items-center gap-1 text-emerald-400">
                      <Clock size={11} />
                      {pingResult.latency_ms != null ? `${pingResult.latency_ms} ms` : '< 1 ms'}
                    </span>
                  </Row>
                  <Row label="Port">{pingResult.port_name || `${pingResult.port}`}</Row>
                </div>
              )}

              {!pingResult.reachable && (
                <div className="bg-pw-base rounded-lg p-3 text-xs text-slate-500">
                  No response on ports {(pingResult.tried_ports || [9100, 80, 443]).join(', ')}
                  <br />Printer may be offline or firewall is blocking access.
                </div>
              )}
            </div>
          ) : null}
        </div>
      </Modal>

      {/* ── SNMP modal ────────────────────────────────────── */}
      <Modal
        open={diagType === 'snmp'}
        onClose={closeDiag}
        title={`SNMP Check — ${printer.name}`}
        size="sm"
      >
        <div className="space-y-4">
          {/* Target info */}
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Globe size={12} />
            <span className="font-mono">{printer.ip_address}</span>
          </div>

          {diagLoading ? (
            <div className="flex items-center gap-2 py-4 text-slate-400 text-sm">
              <Loader2 size={16} className="animate-spin text-[#1D9E75]" />
              Querying SNMP…
            </div>
          ) : snmpResult ? (
            <div className="space-y-3">
              {/* Status */}
              <div className={`flex items-center gap-2 text-sm font-medium ${snmpResult.working ? 'text-emerald-400' : 'text-red-400'}`}>
                {snmpResult.working
                  ? <CheckCircle2 size={16} />
                  : <XCircle size={16} />}
                {snmpResult.working ? 'SNMP responding' : 'SNMP not responding'}
              </div>

              <div className="bg-pw-base rounded-lg p-3 space-y-2 text-xs">
                <Row label="Protocol">{snmpResult.snmp_desc}</Row>
                {snmpResult.working && (
                  <Row label="Printer status">
                    <span className={`capitalize ${snmpResult.status === 'online' ? 'text-emerald-400' : snmpResult.status === 'warning' ? 'text-amber-400' : 'text-slate-400'}`}>
                      {snmpResult.status}
                    </span>
                  </Row>
                )}
                {!snmpResult.working && (
                  <p className="text-slate-500 pt-1">
                    No SNMP response. Check community string, SNMP version, and that SNMP is enabled on the printer.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </>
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
