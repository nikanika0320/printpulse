'use client'
import { createContext, useContext, useState, useCallback, ReactNode } from 'react'
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react'
import type { ToastType } from '@/types'

interface ToastItem {
  id: number
  message: string
  type: ToastType
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} })

let _nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const showToast = useCallback((message: string, type: ToastType = 'success') => {
    const id = _nextId++
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4500)
  }, [])

  const remove = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-4 right-4 z-[200] flex flex-col gap-2 pointer-events-none">
        {toasts.map(t => <ToastCard key={t.id} toast={t} onRemove={remove} />)}
      </div>
    </ToastContext.Provider>
  )
}

function ToastCard({ toast, onRemove }: { toast: ToastItem; onRemove: (id: number) => void }) {
  const styles: Record<ToastType, { wrap: string; icon: JSX.Element }> = {
    success: {
      wrap: 'bg-emerald-950 border-emerald-700/60 text-emerald-100',
      icon: <CheckCircle2 size={15} className="text-emerald-400 flex-shrink-0" />,
    },
    error: {
      wrap: 'bg-red-950 border-red-700/60 text-red-100',
      icon: <XCircle size={15} className="text-red-400 flex-shrink-0" />,
    },
    warning: {
      wrap: 'bg-amber-950 border-amber-700/60 text-amber-100',
      icon: <AlertTriangle size={15} className="text-amber-400 flex-shrink-0" />,
    },
    info: {
      wrap: 'bg-blue-950 border-blue-700/60 text-blue-100',
      icon: <Info size={15} className="text-blue-400 flex-shrink-0" />,
    },
  }
  const s = styles[toast.type]
  return (
    <div
      className={`pointer-events-auto flex items-center gap-3 pl-3 pr-2 py-2.5 rounded-xl border text-sm shadow-xl
        min-w-[260px] max-w-sm ${s.wrap}`}
      style={{ animation: 'pw-toast-in 0.22s ease-out' }}
    >
      {s.icon}
      <span className="flex-1 text-xs leading-snug">{toast.message}</span>
      <button
        onClick={() => onRemove(toast.id)}
        className="opacity-50 hover:opacity-100 transition-opacity p-0.5 rounded"
      >
        <X size={13} />
      </button>
    </div>
  )
}

export const useToast = () => useContext(ToastContext)
