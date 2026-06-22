'use client'
import { useState, useEffect, useCallback } from 'react'
import { getPrinters, getTonerHistory, getPredictions } from '@/lib/api'
import { Printer, TonerReading } from '@/types'
import Select from '@/components/ui/Select'
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer, ReferenceLine } from 'recharts'
import { format } from 'date-fns'
import { Download } from 'lucide-react'

const CARTRIDGE_COLORS: Record<string, string> = {
  black: '#9ca3af', cyan: '#38bdf8', magenta: '#f472b6', yellow: '#facc15'
}
const TIME_OPTIONS = [
  { value: '24',  label: 'Last 24 hours' },
  { value: '72',  label: 'Last 3 days' },
  { value: '168', label: 'Last 7 days' },
  { value: '720', label: 'Last 30 days' },
]

function exportCsv(readings: TonerReading[], printerName: string) {
  const rows = [['Time', 'Cartridge', 'Level (%)'].join(',')]
  readings.forEach(r => {
    rows.push([
      format(new Date(r.recorded_at), 'yyyy-MM-dd HH:mm:ss'),
      r.cartridge,
      String(r.level_pct),
    ].join(','))
  })
  const blob = new Blob([rows.join('\n')], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = `${printerName.replace(/[^a-z0-9]/gi, '_')}_toner.csv`; a.click()
  URL.revokeObjectURL(url)
}

export default function AnalyticsPage() {
  const [printers, setPrinters] = useState<Printer[]>([])
  const [selectedPrinter, setSelectedPrinter] = useState('')
  const [hours, setHours] = useState('168')
  const [gridColor, setGridColor] = useState('#374151')
  const [tickColor, setTickColor] = useState('#6b7280')
  const [readings, setReadings] = useState<TonerReading[]>([])
  const [predictions, setPredictions] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const root = document.documentElement
    const update = () => {
      const style = getComputedStyle(root)
      setGridColor(style.getPropertyValue('--pw-grid').trim() || '#374151')
      setTickColor(style.getPropertyValue('--pw-tick').trim() || '#6b7280')
    }
    update()
    const observer = new MutationObserver(update)
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    getPrinters().then(r => {
      setPrinters(r.data)
      const params = new URLSearchParams(window.location.search)
      const idParam = params.get('printer')
      const found = idParam ? r.data.find((p: Printer) => p.id === idParam) : null
      if (found) setSelectedPrinter(found.id)
      else if (r.data.length > 0) setSelectedPrinter(r.data[0].id)
    })
  }, [])

  useEffect(() => {
    if (!selectedPrinter) return
    setLoading(true)
    Promise.all([
      getTonerHistory(selectedPrinter, parseInt(hours)),
      getPredictions(selectedPrinter)
    ]).then(([hist, pred]) => {
      setReadings(hist.data)
      setPredictions(pred.data)
    }).finally(() => setLoading(false))
  }, [selectedPrinter, hours])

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
  const printerOptions = printers.map(p => ({ value: p.id, label: `${p.name} (${p.ip_address})` }))
  const currentPrinterName = printers.find(p => p.id === selectedPrinter)?.name || 'printer'

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null
    return (
      <div className="bg-pw-card border border-slate-700 rounded-lg px-3 py-2 text-xs">
        <p className="text-slate-400 mb-1">{label}</p>
        {payload.map((p: any) => (
          <p key={p.dataKey} style={{ color: p.color }}>{p.dataKey}: <strong>{p.value}%</strong></p>
        ))}
      </div>
    )
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-lg font-semibold text-pw-text">Analytics</h1>
        {readings.length > 0 && (
          <button
            onClick={() => exportCsv(readings, currentPrinterName)}
            className="flex items-center gap-1.5 text-xs border border-slate-700/50 text-slate-400 hover:text-pw-text px-3 py-1.5 rounded-lg transition-colors"
          >
            <Download size={12} />
            Export CSV
          </button>
        )}
      </div>

      <div className="flex gap-4 mb-6">
        <div className="flex-1">
          <Select
            label="Printer"
            value={selectedPrinter}
            onChange={e => setSelectedPrinter(e.target.value)}
            options={printerOptions.length ? printerOptions : [{ value: '', label: 'No printers' }]}
          />
        </div>
        <div className="w-48">
          <Select label="Time range" value={hours} onChange={e => setHours(e.target.value)} options={TIME_OPTIONS} />
        </div>
      </div>

      {predictions.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {predictions.map(pred => (
            <div key={pred.cartridge} className="bg-pw-card border border-slate-700/50 rounded-xl p-4">
              <p className="text-xs text-slate-500 capitalize mb-1">{pred.cartridge} toner</p>
              {pred.current_level != null && (
                <div className="flex items-baseline gap-1 mb-1">
                  <span className={`text-xl font-semibold ${
                    pred.current_level < 20 ? 'text-red-400' :
                    pred.current_level < 40 ? 'text-amber-400' : 'text-emerald-400'
                  }`}>{pred.current_level}%</span>
                  <span className="text-xs text-slate-600">now</span>
                </div>
              )}
              {pred.days_remaining != null ? (
                <>
                  <p className={`text-sm font-semibold ${pred.days_remaining < 7 ? 'text-red-400' : pred.days_remaining < 14 ? 'text-amber-400' : 'text-slate-300'}`}>
                    ~{Math.round(pred.days_remaining)} days left
                  </p>
                  {pred.daily_usage_pct != null && (
                    <p className="text-xs text-slate-600 mt-0.5">{pred.daily_usage_pct.toFixed(1)}%/day</p>
                  )}
                  {pred.depletion_date && (
                    <p className="text-xs text-slate-600 mt-0.5">depletes {pred.depletion_date}</p>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-500 mt-1">Insufficient data</p>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="bg-pw-card border border-slate-700/50 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-medium text-pw-text">Toner level history</p>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="w-4 border-t border-amber-500 border-dashed inline-block" />
            20% threshold
          </div>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500">
            <div className="w-5 h-5 border-2 border-[#1D9E75] border-t-transparent rounded-full animate-spin mr-3" />
            Loading…
          </div>
        ) : chartData.length === 0 ? (
          <div className="flex items-center justify-center py-16 text-slate-500 text-sm">No data for this period</div>
        ) : (
          <ResponsiveContainer width="100%" height={340}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis dataKey="time" tick={{ fill: tickColor, fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis domain={[0, 100]} tick={{ fill: tickColor, fontSize: 11 }} unit="%" />
              <ReferenceLine y={20} stroke="#f59e0b" strokeDasharray="4 2" strokeWidth={1} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 12, color: '#9ca3af' }} />
              {cartridges.map(c => (
                <Line key={c} type="monotone" dataKey={c} stroke={CARTRIDGE_COLORS[c] || '#6b7280'} dot={false} strokeWidth={2} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
