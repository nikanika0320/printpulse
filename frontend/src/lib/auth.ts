export function getToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('pw_token')
}
export function setToken(token: string) {
  localStorage.setItem('pw_token', token)
}
export function getUser(): any {
  if (typeof window === 'undefined') return null
  const u = localStorage.getItem('pw_user')
  return u ? JSON.parse(u) : null
}
export function setUser(user: any) {
  localStorage.setItem('pw_user', JSON.stringify(user))
}
export function logout() {
  localStorage.removeItem('pw_token')
  localStorage.removeItem('pw_user')
  window.location.href = '/login'
}
export function isAdmin(): boolean {
  return getUser()?.role === 'admin'
}
