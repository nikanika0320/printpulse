'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuthStore } from '@/store/auth'
import { useTheme } from '@/contexts/ThemeContext'
import PrintPulseLogo from '@/components/ui/PrintPulseLogo'
import {
  LayoutDashboard, Printer, Bell, BarChart2,
  Settings, LogOut, Moon, Sun, Menu, X, UserCircle,
} from 'lucide-react'

const nav = [
  { href: '/dashboard',            label: 'Dashboard', icon: LayoutDashboard },
  { href: '/dashboard/printers',   label: 'Printers',  icon: Printer },
  { href: '/dashboard/analytics',  label: 'Analytics', icon: BarChart2 },
  { href: '/dashboard/alerts',     label: 'Alerts',    icon: Bell },
  { href: '/dashboard/settings',   label: 'Settings',  icon: Settings },
]

function SidebarContent({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname()
  const { user, logout } = useAuthStore()
  const { theme, toggleTheme } = useTheme()

  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="px-4 py-4 border-b border-slate-700/50 flex items-center justify-between">
        <Link href="/dashboard" onClick={onClose} className="flex items-center gap-2.5 hover:opacity-75 transition-opacity">
          <PrintPulseLogo className="w-7 h-7" />
          <span className="font-semibold text-pw-text text-sm tracking-tight">PrintPulse</span>
        </Link>
        {onClose && (
          <button onClick={onClose} className="md:hidden text-slate-500 hover:text-pw-text">
            <X size={18} />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 py-3">
        {nav.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
          return (
            <Link
              key={href}
              href={href}
              onClick={onClose}
              className={`flex items-center gap-2.5 px-4 py-2.5 text-sm transition-colors ${
                active
                  ? 'text-pw-text bg-slate-700/40 border-l-2 border-[#1D9E75]'
                  : 'text-slate-400 hover:text-pw-text hover:bg-slate-700/20 border-l-2 border-transparent'
              }`}
            >
              <Icon size={15} />
              {label}
            </Link>
          )
        })}
      </nav>

      {/* Bottom: theme toggle + user */}
      <div className="px-4 py-3 border-t border-slate-700/50 space-y-3">
        <div className="flex items-center gap-2">
          <Moon size={12} className="text-slate-500 flex-shrink-0" />
          <button
            onClick={toggleTheme}
            className={`relative w-10 h-5 rounded-full transition-colors duration-300 flex-shrink-0 ${
              theme === 'light' ? 'bg-[#1D9E75]' : 'bg-slate-700'
            }`}
            aria-label="Toggle theme"
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-300 ${
                theme === 'light' ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
          <Sun size={12} className="text-slate-500 flex-shrink-0" />
        </div>

        <Link
          href="/dashboard/profile"
          onClick={onClose}
          className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
        >
          <div className="w-7 h-7 rounded-full bg-[#1D9E75]/20 flex items-center justify-center text-[#1D9E75] text-xs font-semibold flex-shrink-0">
            {user?.full_name?.charAt(0) || user?.email?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-pw-text truncate">{user?.full_name || user?.email}</p>
            <p className="text-xs text-slate-500 capitalize">{user?.role}</p>
          </div>
          <UserCircle size={13} className="text-slate-500 flex-shrink-0" />
        </Link>

        <button
          onClick={logout}
          className="flex items-center gap-2 text-slate-500 hover:text-red-400 text-xs transition-colors w-full"
        >
          <LogOut size={13} />
          Sign out
        </button>
      </div>
    </div>
  )
}

export default function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = usePathname()

  // Close mobile menu on route change
  useEffect(() => { setMobileOpen(false) }, [pathname])

  // Lock body scroll when open
  useEffect(() => {
    if (mobileOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [mobileOpen])

  return (
    <>
      {/* Mobile hamburger (only on small screens) */}
      <button
        onClick={() => setMobileOpen(true)}
        className="md:hidden fixed top-3 left-3 z-40 p-2 rounded-lg bg-pw-card border border-slate-700/50 text-slate-400 hover:text-pw-text shadow-lg"
        aria-label="Open menu"
      >
        <Menu size={18} />
      </button>

      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-52 flex-shrink-0 bg-pw-card border-r border-slate-700/50 flex-col">
        <SidebarContent />
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          {/* Drawer */}
          <aside className="relative w-64 bg-pw-card border-r border-slate-700/50 flex flex-col shadow-2xl">
            <SidebarContent onClose={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}
    </>
  )
}
