import { create } from 'zustand'
import { getUser, getToken, setToken, setUser, logout as doLogout } from '@/lib/auth'
import { login as apiLogin, getMe } from '@/lib/api'

interface AuthState {
  user: any
  token: string | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => void
  init: () => Promise<void>
  refreshUser: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  loading: true,

  login: async (email, password) => {
    const res = await apiLogin(email, password)
    const { access_token, role, user_id } = res.data
    setToken(access_token)
    const me = await getMe()
    setUser(me.data)
    set({ token: access_token, user: me.data })
  },

  logout: () => {
    doLogout()
    set({ user: null, token: null })
  },

  init: async () => {
    const token = getToken()
    const user = getUser()
    if (token && user) {
      set({ token, user, loading: false })
    } else {
      set({ loading: false })
    }
  },

  refreshUser: async () => {
    try {
      const me = await getMe()
      setUser(me.data)
      set({ user: me.data })
    } catch { /* ignore */ }
  },
}))
