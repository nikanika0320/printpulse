'use client'
import AuthGuard from '@/components/ui/AuthGuard'
import Sidebar from '@/components/ui/Sidebar'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <div className="flex h-screen bg-pw-base overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto pt-12 md:pt-0">{children}</main>
      </div>
    </AuthGuard>
  )
}
