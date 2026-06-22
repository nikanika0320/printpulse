export interface User {
  id: string
  email: string
  full_name: string | null
  role: string
  is_active: boolean
}

export interface PrinterGroup {
  id: string
  name: string
  location: string | null
  department: string | null
}

export interface Printer {
  id: string
  name: string
  ip_address: string
  brand: string
  model: string | null
  group_id: string | null
  snmp_version: number
  snmp_community: string
  snmp_v3_username: string | null
  snmp_v3_auth_protocol: string | null
  snmp_v3_priv_protocol: string | null
  snmp_v3_context_name: string | null
  poll_interval: number
  is_active: boolean
  notes: string | null
  alert_threshold: number | null
  page_count: number
  page_count_updated_at: string | null
  created_at: string
  last_seen: string | null
}

export interface TonerReplacement {
  id: number
  printer_id: string
  cartridge: string
  replaced_by: string | null
  replaced_at: string
  notes: string | null
}

export interface AuditLogEntry {
  id: number
  user_email: string | null
  action: string
  resource_type: string | null
  resource_name: string | null
  details: string | null
  created_at: string
}

export interface TonerData {
  [cartridge: string]: number
}

export interface PredictionData {
  [cartridge: string]: {
    days_remaining: number | null
    depletion_date: string | null
    daily_usage_pct: number | null
  }
}

export interface DashboardPrinter {
  id: string
  name: string
  ip_address: string
  brand: string
  model: string | null
  status: 'online' | 'offline' | 'warning' | 'error' | 'unknown'
  status_msg: string | null
  last_seen: string | null
  toner: TonerData
  predictions: PredictionData
}

export interface TonerReading {
  id: number
  printer_id: string
  cartridge: string
  level_pct: number
  recorded_at: string
}

export interface PrinterEvent {
  id: number
  printer_id: string
  event_type: string
  severity: string
  message: string | null
  occurred_at: string
  resolved_at: string | null
}

export interface AlertRule {
  id: string
  name: string
  rule_type: string
  threshold: number | null
  applies_to: string
  printer_id: string | null
  channels: any[]
  throttle_mins: number
  is_active: boolean
  created_at: string
}

export interface NotificationChannel {
  id: string
  channel: string
  config: Record<string, any>
  is_active: boolean
}

export interface AlertLog {
  id: number
  rule_id: string | null
  rule_name: string | null
  printer_id: string | null
  printer_name: string | null
  channel: string
  sent_at: string
}

export interface ScanResult {
  ip: string
  reachable: boolean
  port: number
  latency_ms: number
}

export type ToastType = 'success' | 'error' | 'warning' | 'info'

export interface Toast {
  id: number
  message: string
  type: ToastType
}
