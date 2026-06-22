export default function PrintPulseLogo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      {/* Printer body */}
      <rect x="3" y="9" width="22" height="13" rx="3" fill="#1D9E75" />
      {/* Paper feed slot (top) */}
      <rect x="8" y="4" width="12" height="8" rx="2" fill="#1D9E75" opacity="0.55" />
      {/* Paper output (white sheet) */}
      <rect x="8" y="18" width="12" height="5.5" rx="1.5" fill="white" opacity="0.92" />
      {/* Pulse line on the paper */}
      <polyline
        points="9.5,21 11,21 12.2,18.8 14,23.5 15.5,17.5 16.8,21 18.5,21"
        stroke="#1D9E75"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      {/* Ink dot indicator on printer body */}
      <circle cx="20" cy="13.5" r="1.3" fill="white" opacity="0.5" />
    </svg>
  )
}
