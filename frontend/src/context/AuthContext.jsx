import { createContext, useContext, useState } from 'react'
import api from '../api/client'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('tucusa_user')
    return raw ? JSON.parse(raw) : null
  })

  const login = async (username, password) => {
    const res = await api.post('/api/auth/login', { username, password })
    const u = { token: res.data.access_token, role: res.data.role, full_name: res.data.full_name }
    localStorage.setItem('tucusa_token', u.token)
    localStorage.setItem('tucusa_user', JSON.stringify(u))
    setUser(u)
    return u
  }

  const logout = async () => {
    try { await api.post('/api/auth/logout') } catch (e) { /* session already gone */ }
    localStorage.clear()
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>
}