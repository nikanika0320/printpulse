'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import {
  getPrinters, createPrinter, updatePrinter, deletePrinter,
  getGroups, importPrinters, getDashboard, scanNetwork
} from '@/lib/api'
import { Printer, PrinterGroup, ScanResult } from '@/types'
import Modal from '@/components/ui/Modal'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import { Plus, Upload, Pencil, Trash2, Printer as PrinterIcon, ChevronUp, ChevronDown, Search, X, Radar, ExternalLink, RefreshCw, CheckSquare } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { useToast } from '@/contexts/ToastContext'
import { formatDistanceToNow } from 'date-fns'
import Link from 'next/link'

const BRANDS = [
  { value: 'hp', label: 'HP' },
  { value: 'canon', label: 'Canon' },
  { value: 'epson', label: 'Epson' },
]
const SNMP_VERSIONS  = [{ value: '1', label: 'SNMPv1' }, { value: '2', label: 'SNMPv2c' }, { value: '3', label: 'SNMPv3' }]
const SECURITY_LEVELS = [{ value: 'noAuthNoPriv', label: 'noAuthNoPriv' }, { value: 'authNoPriv', label: 'authNoPriv' }, { value: 'authPriv', label: 'authPriv' }]
const AUTH_PROTOCOLS  = [{ value: 'md5', label: 'MD5' }, { value: 'sha', label: 'SHA1' }, { value: 'sha256', label: 'SHA256' }, { value: 'sha512', label: 'SHA512' }]
const PRIV_PROTOCOLS  = [{ value: 'des', label: 'DES' }, { value: 'aes', label: 'AES128' }, { value: 'aes256', label: 'AES256' }]

const emptyForm = {
  name: '', ip_address: '', brand: 'hp', model: '', group_id: '',
  snmp_version: '2', snmp_community: 'public',
  snmp_v3_security_level: 'authPriv',
  snmp_v3_username: '', snmp_v3_auth_protocol: 'sha', snmp_v3_auth_password: '',
  snmp_v3_priv_protocol: 'aes', snmp_v3_priv_password: '', snmp_v3_context_name: '',
  poll_interval: 60,
}

type SortKey = 'name' | 'ip_address' | 'brand' | 'model' | 'status' | 'snmp' | 'group' | 'last_seen'
type StatusMap = Record<string, string>

const STATUS_PRIORITY: Record<string, number> = { online: 0, warning: 1, offline: 2, error: 2, unknown: 3 }

function StatusDot({ status }: { status?: string }) {
  const colors: Record<string, string> = { online: 'bg-emerald-400', warning: 'bg-amber-400', offline: 'bg-red-500', error: 'bg-red-500' }
  return <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${colors[status || ''] || 'bg-slate-600'}`} title={status || 'unknown'} />
}

function SortIcon({ active, dir }: { active: boolean; dir: 'asc' | 'desc' }) {
  if (!active) return <ChevronUp size={11} className="opacity-20" />
  return dir === 'asc' ? <ChevronUp size={11} className="text-[#1D9E75]" /> : <ChevronDown size={11} className="text-[#1D9E75]" />
}

export default function PrintersPage() {
  const [printers, setPrinters] = useState<Printer[]>([])
  const [groups, setGroups] = useState<PrinterGroup[]>([])
  const [statusMap, setStatusMap] = useState<StatusMap>({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Printer | null>(null)
  const [form, setForm] = useState({ ...emptyForm })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  // Network scanner
  const [scanModal, setScanModal] = useState(false)
  const [scanSubnet, setScanSubnet] = useState('10.10.20')
  const [scanStart, setScanStart] = useState('1')
  const [scanEnd, setScanEnd] = useState('50')
  const [scanning, setScanning] = useState(false)
  const [scanResults, setScanResults] = useState<ScanResult[]>([])
  const [scanError, setScanError] = useState('')

  // Bulk selection
  const [bulkSelected, setBulkSelected] = useState<Set<string>>(new Set())
  const [bulkActionBusy, setBulkActionBusy] = useState(false)

  // CSV import
  const [csvModal, setCsvModal] = useState(false)
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [csvImporting, setCsvImporting] = useState(false)
  const [csvResult, setCsvResult] = useState<{ created: number; errors: string[] } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { user } = useAuthStore()
  const { showToast } = useToast()
  const isAdmin = user?.role === 'admin'

  const load = useCallback(async () => {
    try {
      const [pp, gg, dash] = await Promise.all([getPrinters(), getGroups(), getDashboard()])
      setPrinters(pp.data); setGroups(gg.data)
      const sm: StatusMap = {}
      ;(dash.data as any[]).forEach(d => { sm[d.id] = d.status })
      setStatusMap(sm)
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  const filtered = printers.filter(p => {
    const q = search.toLowerCase()
    return !q || p.name.toLowerCase().includes(q) || p.ip_address.includes(q)
      || (p.model || '').toLowerCase().includes(q) || p.brand.toLowerCase().includes(q)
  })

  const sortedPrinters = [...filtered].sort((a, b) => {
    let av: any, bv: any
    switch (sortKey) {
      case 'name':       av = a.name.toLowerCase(); bv = b.name.toLowerCase(); break
      case 'ip_address':
        av = a.ip_address.split('.').map(n => n.padStart(3, '0')).join('.')
        bv = b.ip_address.split('.').map(n => n.padStart(3, '0')).join('.')
        break
      case 'brand':      av = a.brand; bv = b.brand; break
      case 'model':      av = (a.model || '').toLowerCase(); bv = (b.model || '').toLowerCase(); break
      case 'status':
        av = STATUS_PRIORITY[statusMap[a.id] || 'unknown'] ?? 3
        bv = STATUS_PRIORITY[statusMap[b.id] || 'unknown'] ?? 3
        break
      case 'snmp':       av = a.snmp_version; bv = b.snmp_version; break
      case 'group':
        av = groups.find(g => g.id === a.group_id)?.name || ''
        bv = groups.find(g => g.id === b.group_id)?.name || ''
        break
      case 'last_seen':
        av = a.last_seen ? new Date(a.last_seen).getTime() : 0
        bv = b.last_seen ? new Date(b.last_seen).getTime() : 0
        break
      default: av = a.name; bv = b.name
    }
    const cmp = av < bv ? -1 : av > bv ? 1 : 0
    return sortDir === 'asc' ? cmp : -cmp
  })

  const openAdd = () => { setEditing(null); setForm({ ...emptyForm }); setError(''); setModalOpen(true) }
  const openEdit = (p: Printer) => {
    setEditing(p)
    const hasAuth = !!p.snmp_v3_auth_protocol
    const hasPriv = !!p.snmp_v3_priv_protocol
    const secLevel = !hasAuth ? 'noAuthNoPriv' : !hasPriv ? 'authNoPriv' : 'authPriv'
    setForm({
      name: p.name, ip_address: p.ip_address, brand: p.brand, model: p.model || '',
      group_id: p.group_id || '', snmp_version: String(p.snmp_version ?? 2),
      snmp_community: p.snmp_community, snmp_v3_security_level: secLevel,
      snmp_v3_username: p.snmp_v3_username || '', snmp_v3_auth_protocol: p.snmp_v3_auth_protocol || 'sha',
      snmp_v3_auth_password: '', snmp_v3_priv_protocol: p.snmp_v3_priv_protocol || 'aes',
      snmp_v3_priv_password: '', snmp_v3_context_name: p.snmp_v3_context_name || '',
      poll_interval: p.poll_interval,
    })
    setError(''); setModalOpen(true)
  }

  const handleSave = async () => {
    setSaving(true); setError('')
    try {
      const version = parseInt(form.snmp_version)
      const payload: any = {
        name: form.name, brand: form.brand, model: form.model || null,
        group_id: form.group_id || null, snmp_version: version,
        snmp_community: version !== 3 ? form.snmp_community : 'public', poll_interval: form.poll_interval,
      }
      if (version === 3) {
        const lvl = form.snmp_v3_security_level
        payload.snmp_v3_username = form.snmp_v3_username
        payload.snmp_v3_context_name = form.snmp_v3_context_name || null
        payload.snmp_v3_auth_protocol = lvl !== 'noAuthNoPriv' ? form.snmp_v3_auth_protocol : null
        if (lvl !== 'noAuthNoPriv' && form.snmp_v3_auth_password) payload.snmp_v3_auth_password = form.snmp_v3_auth_password
        payload.snmp_v3_priv_protocol = lvl === 'authPriv' ? form.snmp_v3_priv_protocol : null
        if (lvl === 'authPriv' && form.snmp_v3_priv_password) payload.snmp_v3_priv_password = form.snmp_v3_priv_password
      }
      if (!editing) payload.ip_address = form.ip_address
      editing ? await updatePrinter(editing.id, payload) : await createPrinter(payload)
      setModalOpen(false)
      load()
      showToast(editing ? 'Printer updated' : 'Printer added', 'success')
    } catch (e: any) {
      setError(e.response?.data?.detail || 'Save failed')
    } finally { setSaving(false) }
  }

  const handleDelete = async (p: Printer) => {
    if (!confirm(`Remove "${p.name}"?`)) return
    await deletePrinter(p.id)
    showToast('Printer removed', 'warning')
    load()
  }

  const toggleSelect = (id: string) => {
    setBulkSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (bulkSelected.size === sortedPrinters.length) setBulkSelected(new Set())
    else setBulkSelected(new Set(sortedPrinters.map(p => p.id)))
  }

  const handleBulkPoll = async () => {
    if (!bulkSelected.size) return
    setBulkActionBusy(true)
    const { forcePollPrinter } = await import('@/lib/api')
    let ok = 0
    for (const id of bulkSelected) {
      try { await forcePollPrinter(id); ok++ } catch {}
    }
    showToast(`Force-polled ${ok} of ${bulkSelected.size} printers`, ok === bulkSelected.size ? 'success' : 'warning')
    setBulkSelected(new Set())
    setBulkActionBusy(false)
    load()
  }

  const handleBulkDelete = async () => {
    if (!bulkSelected.size || !confirm(`Remove ${bulkSelected.size} printer(s)?`)) return
    setBulkActionBusy(true)
    let ok = 0
    for (const id of bulkSelected) {
      try { await deletePrinter(id); ok++ } catch {}
    }
    showToast(`Removed ${ok} printer(s)`, 'warning')
    setBulkSelected(new Set())
    setBulkActionBusy(false)
    load()
  }

  // Network scan
  const handleScan = async () => {
    setScanning(true); setScanError(''); setScanResults([])
    try {
      const res = await scanNetwork({ subnet: scanSubnet, start: parseInt(scanStart), end: parseInt(scanEnd) })
      setScanResults(res.data)
      if (res.data.length === 0) setScanError('No responding devices found in this range.')
    } catch (e: any) {
      setScanError(e.response?.data?.detail || 'Scan failed')
    } finally { setScanning(false) }
  }

  const handleAddFromScan = async (ip: string) => {
    const name = `Printer-${ip.split('.').pop()}`
    try {
      await createPrinter({ name, ip_address: ip, brand: 'hp', snmp_community: 'public', snmp_version: 2 })
      showToast(`Added ${ip} as ${name}`, 'success')
      load()
    } catch (e: any) {
      showToast(e.response?.data?.detail || 'Failed to add printer', 'error')
    }
  }

  // CSV import
  const handleCsvImport = async () => {
    if (!csvFile) return
    setCsvImporting(true); setCsvResult(null)
    try {
      const res = await importPrinters(csvFile)
      setCsvResult(res.data)
      if (res.data.created > 0) { load(); showToast(`Imported ${res.data.created} printers`, 'success') }
    } catch (e: any) {
      showToast(e.response?.data?.detail || 'Import failed', 'error')
    } finally { setCsvImporting(false) }
  }

  const groupOptions = [{ value: '', label: 'No group' }, ...groups.map(g => ({ value: g.id, label: g.name }))]
  const isV3 = form.snmp_version === '3'

  const Th = ({ label, sk }: { label: string; sk: SortKey }) => (
    <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase cursor-pointer hover:text-slate-400 select-none" onClick={() => handleSort(sk)}>
      <span className="flex items-center gap-1">{label}<SortIcon active={sortKey === sk} dir={sortDir} /></span>
    </th>
  )

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
        <h1 className="text-lg font-semibold text-pw-text">Printers</h1>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Search */}
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search…"
              className="pl-7 pr-7 py-1.5 text-xs bg-pw-input border border-slate-700/50 rounded-lg text-pw-text placeholder-slate-500 focus:outline-none focus:border-[#1D9E75]/60 w-40"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-pw-text">
                <X size={11} />
              </button>
            )}
          </div>
          {isAdmin && (
            <>
              <button
                onClick={() => { setScanModal(true); setScanResults([]); setScanError('') }}
                className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-pw-text border border-slate-700/50 rounded-lg px-3 py-1.5 transition-colors"
              >
                <Radar size={12} />
                Scan Network
              </button>
              <button
                onClick={() => { setCsvModal(true); setCsvFile(null); setCsvResult(null) }}
                className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-pw-text border border-slate-700/50 rounded-lg px-3 py-1.5 transition-colors"
              >
                <Upload size={12} />
                Import CSV
              </button>
              <button
                onClick={openAdd}
                className="flex items-center gap-1.5 text-xs bg-[#1D9E75] hover:bg-[#0F6E56] text-white rounded-lg px-3 py-1.5 transition-colors"
              >
                <Plus size={12} />
                Add Printer
              </button>
            </>
          )}
        </div>
      </div>

      {/* Bulk action bar */}
      {bulkSelected.size > 0 && (
        <div className="mb-3 flex items-center gap-3 bg-[#1D9E75]/10 border border-[#1D9E75]/30 rounded-xl px-4 py-2.5">
          <CheckSquare size={14} className="text-[#1D9E75]" />
          <span className="text-sm text-pw-text">{bulkSelected.size} selected</span>
          <div className="flex items-center gap-2 ml-auto">
            {isAdmin && (
              <button
                onClick={handleBulkPoll}
                disabled={bulkActionBusy}
                className="flex items-center gap-1.5 text-xs border border-slate-700 text-slate-400 hover:text-pw-text px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
              >
                <RefreshCw size={11} className={bulkActionBusy ? 'animate-spin' : ''} />
                Force Poll
              </button>
            )}
            {isAdmin && (
              <button
                onClick={handleBulkDelete}
                disabled={bulkActionBusy}
                className="flex items-center gap-1.5 text-xs border border-red-700/50 text-red-400 hover:text-red-300 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
              >
                <Trash2 size={11} />
                Delete
              </button>
            )}
            <button
              onClick={() => setBulkSelected(new Set())}
              className="text-xs text-slate-500 hover:text-pw-text px-2 py-1.5 transition-colors"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-500">
          <div className="w-5 h-5 border-2 border-[#1D9E75] border-t-transparent rounded-full animate-spin mr-3" />
          Loading…
        </div>
      ) : (
        <div className="bg-pw-card border border-slate-700/50 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700/50">
                <th className="px-4 py-3 w-8">
                  <input
                    type="checkbox"
                    className="accent-[#1D9E75] cursor-pointer"
                    checked={sortedPrinters.length > 0 && bulkSelected.size === sortedPrinters.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className="px-2 py-3 w-6" />
                <Th label="Name"      sk="name" />
                <Th label="IP"        sk="ip_address" />
                <Th label="Brand"     sk="brand" />
                <Th label="Model"     sk="model" />
                <Th label="SNMP"      sk="snmp" />
                <Th label="Group"     sk="group" />
                <Th label="Last seen" sk="last_seen" />
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {sortedPrinters.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-slate-500">
                    <PrinterIcon size={28} className="mx-auto mb-2 opacity-30" />
                    {search ? `No printers match "${search}"` : 'No printers yet. Add one to get started.'}
                  </td>
                </tr>
              ) : sortedPrinters.map((p, i) => {
                const group = groups.find(g => g.id === p.group_id)
                const snmpLabel = p.snmp_version === 3
                  ? `v3 · ${p.snmp_v3_username || '—'}`
                  : `v${p.snmp_version}c · ${p.snmp_community}`
                const isChecked = bulkSelected.has(p.id)
                return (
                  <tr key={p.id} className={`border-b border-slate-700/30 hover:bg-slate-700/10 ${i % 2 !== 0 ? 'bg-slate-900/20' : ''} ${isChecked ? 'bg-[#1D9E75]/5' : ''}`}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        className="accent-[#1D9E75] cursor-pointer"
                        checked={isChecked}
                        onChange={() => toggleSelect(p.id)}
                      />
                    </td>
                    <td className="px-2 py-3"><StatusDot status={statusMap[p.id]} /></td>
                    <td className="px-4 py-3 text-pw-text font-medium">
                      <Link href={`/dashboard/printers/${p.id}`} className="hover:text-[#1D9E75] transition-colors flex items-center gap-1">
                        {p.name}
                        <ExternalLink size={10} className="opacity-30" />
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-400 font-mono text-xs">{p.ip_address}</td>
                    <td className="px-4 py-3 text-slate-400 uppercase text-xs">{p.brand}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs">{p.model || '—'}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs font-mono">{snmpLabel}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs">{group?.name || '—'}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">
                      {p.last_seen ? formatDistanceToNow(new Date(p.last_seen), { addSuffix: true }) : 'Never'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 justify-end">
                        {isAdmin && <button onClick={() => openEdit(p)} className="text-slate-500 hover:text-pw-text transition-colors"><Pencil size={13} /></button>}
                        {isAdmin && <button onClick={() => handleDelete(p)} className="text-slate-500 hover:text-red-400 transition-colors"><Trash2 size={13} /></button>}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Printer' : 'Add Printer'} size="md">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="HP-Floor2-MFP" required />
            <Input label="IP Address" value={form.ip_address} onChange={e => setForm(f => ({ ...f, ip_address: e.target.value }))} placeholder="10.10.20.220" required disabled={!!editing} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Brand" value={form.brand} onChange={e => setForm(f => ({ ...f, brand: e.target.value }))} options={BRANDS} />
            <Input label="Model (optional)" value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} placeholder="LaserJet Pro M404n" />
          </div>
          <Select label="Group (optional)" value={form.group_id} onChange={e => setForm(f => ({ ...f, group_id: e.target.value }))} options={groupOptions} />
          <div className="border border-slate-700/50 rounded-lg p-3 space-y-3">
            <p className="text-xs font-medium text-slate-400 uppercase">SNMP Settings</p>
            <div className="grid grid-cols-2 gap-3">
              <Select label="SNMP version" value={form.snmp_version} onChange={e => setForm(f => ({ ...f, snmp_version: e.target.value }))} options={SNMP_VERSIONS} />
              {!isV3 ? (
                <Input label="Community string" value={form.snmp_community} onChange={e => setForm(f => ({ ...f, snmp_community: e.target.value }))} placeholder="public" />
              ) : (
                <Input label="Context name" value={form.snmp_v3_context_name} onChange={e => setForm(f => ({ ...f, snmp_v3_context_name: e.target.value }))} />
              )}
            </div>
            {isV3 && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Security name" value={form.snmp_v3_username} onChange={e => setForm(f => ({ ...f, snmp_v3_username: e.target.value }))} placeholder="monitoring" required />
                  <Select label="Security level" value={form.snmp_v3_security_level} onChange={e => setForm(f => ({ ...f, snmp_v3_security_level: e.target.value }))} options={SECURITY_LEVELS} />
                </div>
                {(form.snmp_v3_security_level !== 'noAuthNoPriv') && (
                  <div className="grid grid-cols-2 gap-3">
                    <Select label="Auth protocol" value={form.snmp_v3_auth_protocol} onChange={e => setForm(f => ({ ...f, snmp_v3_auth_protocol: e.target.value }))} options={AUTH_PROTOCOLS} />
                    <Input label="Auth passphrase" type="password" value={form.snmp_v3_auth_password} onChange={e => setForm(f => ({ ...f, snmp_v3_auth_password: e.target.value }))} placeholder={editing ? '(unchanged)' : 'passphrase'} />
                  </div>
                )}
                {form.snmp_v3_security_level === 'authPriv' && (
                  <div className="grid grid-cols-2 gap-3">
                    <Select label="Privacy protocol" value={form.snmp_v3_priv_protocol} onChange={e => setForm(f => ({ ...f, snmp_v3_priv_protocol: e.target.value }))} options={PRIV_PROTOCOLS} />
                    <Input label="Privacy passphrase" type="password" value={form.snmp_v3_priv_password} onChange={e => setForm(f => ({ ...f, snmp_v3_priv_password: e.target.value }))} placeholder={editing ? '(unchanged)' : 'passphrase'} />
                  </div>
                )}
              </div>
            )}
          </div>
          <Input label="Poll interval (seconds)" type="number" value={form.poll_interval} onChange={e => setForm(f => ({ ...f, poll_interval: parseInt(e.target.value) || 60 }))} min={10} max={3600} />
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="flex-1 border border-slate-700 text-slate-400 hover:text-pw-text rounded-lg py-2 text-sm transition-colors">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="flex-1 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white rounded-lg py-2 text-sm transition-colors">
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Network scan modal */}
      <Modal open={scanModal} onClose={() => setScanModal(false)} title="Scan Network" size="md">
        <div className="space-y-4">
          <p className="text-xs text-slate-500">Scan an IP range to discover printers on your network. TCP connection is tested on ports 9100, 80, 443.</p>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <Input label="Subnet" value={scanSubnet} onChange={e => setScanSubnet(e.target.value)} placeholder="10.10.20" />
            </div>
            <Input label="Start" type="number" value={scanStart} onChange={e => setScanStart(e.target.value)} min={1} max={254} />
            <Input label="End" type="number" value={scanEnd} onChange={e => setScanEnd(e.target.value)} min={1} max={254} />
          </div>
          <button
            onClick={handleScan}
            disabled={scanning}
            className="w-full bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white rounded-lg py-2 text-sm transition-colors flex items-center justify-center gap-2"
          >
            {scanning ? (
              <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Scanning {scanSubnet}.{scanStart}–{scanEnd}…</>
            ) : (
              <><Radar size={14} />Start Scan</>
            )}
          </button>
          {scanError && <p className="text-amber-400 text-xs">{scanError}</p>}
          {scanResults.length > 0 && (
            <div className="border border-slate-700/50 rounded-xl overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-700/30 bg-slate-900/20">
                <p className="text-xs text-slate-400">{scanResults.length} device{scanResults.length !== 1 ? 's' : ''} found</p>
              </div>
              <div className="divide-y divide-slate-700/30 max-h-64 overflow-y-auto">
                {scanResults.map(r => {
                  const alreadyAdded = printers.some(p => p.ip_address === r.ip)
                  return (
                    <div key={r.ip} className="px-4 py-2.5 flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-mono text-pw-text">{r.ip}</p>
                        <p className="text-xs text-slate-500">Port {r.port} · {r.latency_ms}ms</p>
                      </div>
                      {alreadyAdded ? (
                        <span className="text-xs text-slate-500">Already added</span>
                      ) : (
                        <button
                          onClick={() => handleAddFromScan(r.ip)}
                          className="text-xs text-[#1D9E75] border border-[#1D9E75]/40 px-2.5 py-1 rounded-lg hover:bg-[#1D9E75]/10 transition-colors"
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* CSV Import modal */}
      <Modal open={csvModal} onClose={() => setCsvModal(false)} title="Import from CSV" size="sm">
        <div className="space-y-4">
          <div className="text-xs text-slate-500 space-y-1">
            <p>Required columns: <span className="font-mono text-pw-text">name, ip_address, brand</span></p>
            <p>Optional: <span className="font-mono text-pw-text">model, snmp_community, location, department</span></p>
          </div>
          <div
            className="border-2 border-dashed border-slate-700/60 rounded-xl p-6 text-center cursor-pointer hover:border-[#1D9E75]/50 transition-colors"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={20} className="mx-auto mb-2 text-slate-500" />
            {csvFile ? (
              <p className="text-sm text-pw-text">{csvFile.name}</p>
            ) : (
              <p className="text-sm text-slate-500">Click to select CSV file</p>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={e => { setCsvFile(e.target.files?.[0] || null); setCsvResult(null) }}
            />
          </div>
          {csvResult && (
            <div className={`text-xs rounded-lg p-3 ${csvResult.created > 0 ? 'bg-emerald-900/20 border border-emerald-700/30 text-emerald-300' : 'bg-amber-900/20 border border-amber-700/30 text-amber-300'}`}>
              <p className="font-medium">Imported {csvResult.created} printer{csvResult.created !== 1 ? 's' : ''}</p>
              {csvResult.errors.map((e, i) => <p key={i} className="text-red-400 mt-1">{e}</p>)}
            </div>
          )}
          <div className="flex gap-3">
            <button onClick={() => setCsvModal(false)} className="flex-1 border border-slate-700 text-slate-400 hover:text-pw-text rounded-lg py-2 text-sm transition-colors">Close</button>
            <button
              onClick={handleCsvImport}
              disabled={!csvFile || csvImporting}
              className="flex-1 bg-[#1D9E75] hover:bg-[#0F6E56] disabled:opacity-50 text-white rounded-lg py-2 text-sm transition-colors"
            >
              {csvImporting ? 'Importing…' : 'Import'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
