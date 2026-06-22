interface TonerBarProps { cartridge: string; level: number; showLabel?: boolean }

const COLORS: Record<string, { bar: string; label: string }> = {
  black:   { bar: '#6b7280', label: 'K' },
  cyan:    { bar: '#0ea5e9', label: 'C' },
  magenta: { bar: '#ec4899', label: 'M' },
  yellow:  { bar: '#eab308', label: 'Y' },
}

function getBarColor(level: number) {
  if (level > 25) return undefined
  if (level > 10) return '#f59e0b'
  return '#ef4444'
}

export default function TonerBar({ cartridge, level, showLabel = true }: TonerBarProps) {
  const c = COLORS[cartridge] || { bar: '#6b7280', label: '?' }

  if (level === -2) {
    return (
      <div className="flex items-center gap-2">
        {showLabel && <span className="text-xs text-slate-500 w-3 font-mono">{c.label}</span>}
        <div className="flex-1 flex items-center">
          <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-amber-900/40 border border-amber-600/40 text-amber-400">
            Not inserted
          </span>
        </div>
      </div>
    )
  }

  if (level === -1) {
    return (
      <div className="flex items-center gap-2">
        {showLabel && <span className="text-xs text-slate-500 w-3 font-mono">{c.label}</span>}
        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--pw-track)' }}>
          <div
            className="h-full rounded-full"
            style={{
              width: '100%',
              background: 'repeating-linear-gradient(60deg,var(--pw-stripe1) 0px,var(--pw-stripe1) 4px,var(--pw-stripe2) 4px,var(--pw-stripe2) 8px)',
            }}
          />
        </div>
        <span className="text-xs text-slate-500 w-8 text-right">OK</span>
      </div>
    )
  }

  const barColor = getBarColor(level) || c.bar
  return (
    <div className="flex items-center gap-2">
      {showLabel && <span className="text-xs text-slate-500 w-3 font-mono">{c.label}</span>}
      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--pw-track)' }}>
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${level}%`, backgroundColor: barColor }}
        />
      </div>
      <span className="text-xs text-slate-400 w-8 text-right">{level}%</span>
    </div>
  )
}
