interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  options: { value: string; label: string }[]
}
export default function Select({ label, options, className = '', ...props }: SelectProps) {
  return (
    <div>
      {label && <label className="block text-sm text-slate-400 mb-1.5">{label}</label>}
      <select
        {...props}
        className={`w-full bg-pw-input border border-slate-700 rounded-lg px-3 py-2.5 text-pw-text text-sm focus:outline-none focus:border-[#1D9E75] transition-colors ${className}`}
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}
