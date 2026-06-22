interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}
export default function Input({ label, error, className = '', ...props }: InputProps) {
  return (
    <div>
      {label && <label className="block text-sm text-slate-400 mb-1.5">{label}</label>}
      <input
        {...props}
        className={`w-full bg-pw-input border ${error ? 'border-red-600' : 'border-slate-700'} rounded-lg px-3 py-2.5 text-pw-text text-sm placeholder-slate-600 focus:outline-none focus:border-[#1D9E75] transition-colors ${className}`}
      />
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  )
}
