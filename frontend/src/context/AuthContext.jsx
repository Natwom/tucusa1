import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import api from '../api/client'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

const IDLE_LIMIT_MS = 30 * 60 * 1000 // sign out after 30 minutes without activity

// Reads the "exp" claim from a JWT locally (no network call).
function tokenExpiry(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)).exp || null
  } catch {
    return null
  }
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem('tucusa_user')
    if (!raw) return null
    const u = JSON.parse(raw)
    if (!u?.token) return null
    const exp = tokenExpiry(u.token)
    if (exp && exp * 1000 <= Date.now()) {
      localStorage.clear()
      sessionStorage.clear()
      return null
    }
    return u
  } catch {
    localStorage.clear()
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser)
  const lastActivity = useRef(Date.now())

  const login = async (username, password) => {
    const res = await api.post('/api/auth/login', { username, password })
    const u = { token: res.data.access_token, role: res.data.role, full_name: res.data.full_name }
    localStorage.setItem('tucusa_token', u.token)
    localStorage.setItem('tucusa_user', JSON.stringify(u))
    lastActivity.current = Date.now()
    setUser(u)
    return u
  }

  const logout = useCallback(async () => {
    const token = localStorage.getItem('tucusa_token')
    // Clear locally first so logout is instant even if the server is slow.
    localStorage.clear()
    sessionStorage.clear()
    setUser(null)
    if (token) {
      api.post('/api/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {
        /* session already gone */
      })
    }
  }, [])

  // Idle sign-out: protects shared computers at polling stations.
  useEffect(() => {
    if (!user) return undefined
    const mark = () => { lastActivity.current = Date.now() }
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart']
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }))
    const timer = setInterval(() => {
      if (Date.now() - lastActivity.current > IDLE_LIMIT_MS) logout()
    }, 30000)
    return () => {
      clearInterval(timer)
      events.forEach((e) => window.removeEventListener(e, mark))
    }
  }, [user, logout])

  // Signing out in one tab signs out every other open tab.
  useEffect(() => {
    const onStorage = (e) => {
      if ((e.key === null || e.key === 'tucusa_user') && !localStorage.getItem('tucusa_user')) {
        setUser(null)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>
}