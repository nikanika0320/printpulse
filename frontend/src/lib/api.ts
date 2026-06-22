import axios from 'axios'

// Derive backend URL from the host the browser is on, so LAN clients work too.
// e.g. http://10.0.90.150:3000 → http://10.0.90.150:8000
const getBaseUrl = () => {
  if (typeof window === 'undefined') return 'http://localhost:8000'
  const { protocol, hostname } = window.location
  return `${protocol}//${hostname}:8000`
}

const api = axios.create({ baseURL: getBaseUrl(), timeout: 15000 })

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('pw_token')
    if (token) config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('pw_token')
      localStorage.removeItem('pw_user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

// ── Auth ──────────────────────────────────────────────────────────────────────
export const login = (email: string, password: string) =>
  api.post('/auth/login', new URLSearchParams({ username: email, password }), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  })
export const getMe = () => api.get('/auth/me')
export const getUsers = () => api.get('/auth/users')
export const createUser = (d: any) => api.post('/auth/users', d)
export const updateUser = (id: string, d: any) => api.patch(`/auth/users/${id}`, d)
export const deleteUser = (id: string) => api.delete(`/auth/users/${id}`)
export const adminReset2FA = (id: string) => api.post(`/auth/users/${id}/reset-2fa`)
export const adminUnlockUser = (id: string) => api.post(`/auth/users/${id}/unlock`)
export const adminResetPassword = (id: string, password: string) => api.post(`/auth/users/${id}/reset-password`, { password })

// ── Printers ──────────────────────────────────────────────────────────────────
export const getPrinters = () => api.get('/printers/')
export const getPrinter = (id: string) => api.get(`/printers/${id}`)
export const createPrinter = (d: any) => api.post('/printers/', d)
export const updatePrinter = (id: string, d: any) => api.patch(`/printers/${id}`, d)
export const deletePrinter = (id: string) => api.delete(`/printers/${id}`)
export const importPrinters = (file: File) => {
  const fd = new FormData(); fd.append('file', file)
  return api.post('/printers/import/csv', fd)
}
export const getGroups = () => api.get('/printers/groups')
export const createGroup = (d: any) => api.post('/printers/groups', d)
export const pingPrinter = (id: string) => api.post(`/printers/${id}/ping`)
export const snmpCheckPrinter = (id: string) => api.post(`/printers/${id}/snmp-check`)
export const forcePollPrinter = (id: string) => api.post(`/printers/${id}/force-poll`)
export const scanNetwork = (d: { subnet: string; start: number; end: number }) =>
  api.post('/printers/scan-network', d, { timeout: 60000 })

// ── Monitoring ────────────────────────────────────────────────────────────────
export const getDashboard = () => api.get('/monitoring/dashboard')
export const getTonerHistory = (id: string, hours = 168) =>
  api.get(`/monitoring/printers/${id}/toner?hours=${hours}`)
export const getPredictions = (id: string) => api.get(`/monitoring/printers/${id}/predictions`)
export const getEvents = (params?: Record<string, any>) =>
  api.get('/monitoring/events', { params })
export const resolveEvent = (id: number) => api.post(`/monitoring/events/${id}/resolve`)

// ── Alerts ────────────────────────────────────────────────────────────────────
export const getAlertRules = () => api.get('/alerts/rules')
export const createAlertRule = (d: any) => api.post('/alerts/rules', d)
export const toggleAlertRule = (id: string) => api.patch(`/alerts/rules/${id}`)
export const deleteAlertRule = (id: string) => api.delete(`/alerts/rules/${id}`)
export const getChannels = () => api.get('/alerts/channels')
export const upsertChannel = (type: string, d: any) => api.put(`/alerts/channels/${type}`, d)
export const testChannel = (type: string) => api.post(`/alerts/channels/${type}/test`)
export const getAlertLogs = (limit = 50) => api.get(`/alerts/logs?limit=${limit}`)

// ── Toner Replacements ────────────────────────────────────────────────────────
export const getTonerReplacements = (id: string) => api.get(`/printers/${id}/replacements`)
export const addTonerReplacement = (id: string, d: { cartridge: string; notes?: string }) =>
  api.post(`/printers/${id}/replacements`, d)

// ── Audit ─────────────────────────────────────────────────────────────────────
export const getAuditLogs = (limit = 100) => api.get(`/audit/logs?limit=${limit}`)

// ── Profile ───────────────────────────────────────────────────────────────────
export const updateProfile = (d: { full_name?: string; password?: string }) => api.patch('/auth/me', d)

// ── Password Reset ────────────────────────────────────────────────────────────
export const forgotPassword = (email: string) =>
  api.post('/auth/forgot-password', { email })
export const resetPassword = (token: string, password: string) =>
  api.post('/auth/reset-password', { token, password })

// ── 2FA ───────────────────────────────────────────────────────────────────────
export const get2FASetup = () => api.get('/auth/2fa/setup')
export const enable2FA = (code: string) => api.post('/auth/2fa/enable', { code })
export const disable2FA = (code: string) => api.post('/auth/2fa/disable', { code })
export const verify2FALogin = (two_fa_token: string, code: string) =>
  api.post('/auth/2fa/verify-login', { two_fa_token, code })

// ── Forced 2FA setup (during login flow, no access token yet) ─────────────────
export const getForced2FASetup = (setup_token: string) =>
  api.get(`/auth/2fa/forced-setup?setup_token=${setup_token}`)
export const confirmForced2FA = (setup_token: string, code: string) =>
  api.post(`/auth/2fa/forced-setup?setup_token=${setup_token}`, { code })

// ── Roles ─────────────────────────────────────────────────────────────────────
export const getRoles = () => api.get('/auth/roles')
export const setUserRole = (id: string, role: string) => api.patch(`/auth/users/${id}/role`, { role })

// ── License ───────────────────────────────────────────────────────────────────
export const getLicenseStatus = () => api.get('/license/status')

// ── Reports ───────────────────────────────────────────────────────────────────
export const downloadPdfReport = async (): Promise<void> => {
  const res = await api.get('/monitoring/report/pdf', { responseType: 'blob' })
  const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `printpulse_report_${new Date().toISOString().slice(0, 10)}.pdf`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
