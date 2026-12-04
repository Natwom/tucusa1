import axios from 'axios'

// Strip any trailing slash so "https://x.com/" + "/auth/login" doesn't become "//auth/login".
const baseURL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '')

const api = axios.create({ baseURL })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('tucusa_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.clear()
      if (!location.pathname.startsWith('/login')) location.href = '/login'
    }
    return Promise.reject(err)
  }
)

// Turns any axios error into a readable string (handles FastAPI 422 arrays too).
export function errMsg(err, fallback = 'Something went wrong.') {
  const d = err?.response?.data?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d)) return d.map((x) => x.msg).join(' ')
  if (err?.response?.data?.message) return err.response.data.message
  if (err?.message === 'Network Error')
    return `Cannot reach the server at ${baseURL}. Check that the backend is awake and VITE_API_URL / CORS_ORIGINS are correct.`
  return fallback
}

export default api