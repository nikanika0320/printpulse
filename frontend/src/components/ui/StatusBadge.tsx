export default function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { color: string; dot: string; label: string }> = {
    online:  { color: 'bg-emerald-900/30 text-emerald-400 border-emerald-700/40', dot: 'bg-emerald-400', label: 'Online' },
    offline: { color: 'bg-red-900/30 text-red-400 border-red-700/40', dot: 'bg-red-400', label: 'Offline' },
    warning: { color: 'bg-amber-900/30 text-amber-400 border-amber-700/40', dot: 'bg-amber-400', label: 'Warning' },
    error:   { color: 'bg-red-900/30 text-red-400 border-red-700/40', dot: 'bg-red-400', label: 'Error' },
    unknown: { color: 'bg-slate-700/30 text-slate-400 border-slate-600/40', dot: 'bg-slate-400', label: 'Unknown' },
  }
  const s = map[status] || map.unknown
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs border ${s.color}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  )
}
