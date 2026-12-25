import { createContext, useContext, useState } from 'react'
import api from '../api/client'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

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

  const login = async (username, password) => {
    const res = await api.post('/api/auth/login', { username, password })
    const u = { token: res.data.access_token, role: res.data.role, full_name: res.data.full_name }
    localStorage.setItem('tucusa_token', u.token)
    localStorage.setItem('tucusa_user', JSON.stringify(u))
    setUser(u)
    return u
  }

  const logout = async () => {
    const token = user?.token
    // Clear locally first so logout is instant even if the server is slow.
    localStorage.clear()
    sessionStorage.clear()
    setUser(null)
    if (token) {
      api.post('/api/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {
        /* session already gone */
      })
    }
  }

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>
}