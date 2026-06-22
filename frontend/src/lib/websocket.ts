type Handler = (data: any) => void

class WSClient {
  private ws: WebSocket | null = null
  private handlers = new Map<string, Set<Handler>>()
  private reconnectTimer: any = null
  private url: string

  constructor(url: string) {
    this.url = url
  }

  connect(token: string) {
    if (this.ws?.readyState === WebSocket.OPEN) return
    this.ws = new WebSocket(`${this.url}/ws?token=${token}`)

    this.ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)
        this.handlers.get(msg.type)?.forEach(h => h(msg.data))
      } catch {}
    }

    this.ws.onclose = () => {
      this.reconnectTimer = setTimeout(() => this.connect(token), 3000)
    }

    this.ws.onopen = () => {
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    }
  }

  on(type: string, handler: Handler) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set())
    this.handlers.get(type)!.add(handler)
  }

  off(type: string, handler: Handler) {
    this.handlers.get(type)?.delete(handler)
  }

  disconnect() {
    this.ws?.close()
  }
}

const WS_URL = (process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000').replace(/^http/, 'ws').replace(/^https/, 'wss')
export const wsClient = new WSClient(WS_URL)
