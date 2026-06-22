'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/auth'

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, init } = useAuthStore()
  const router = useRouter()

  useEffect(() => { init() }, [init])
  useEffect(() => {
    if (!loading && !user) router.push('/login')
  }, [user, loading, router])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0f1117] flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-400">
          <div className="w-4 h-4 border-2 border-[#1D9E75] border-t-transparent rounded-full animate-spin" />
          Loading...
        </div>
      </div>
    )
  }
  if (!user) return null
  return <>{children}</>
}
