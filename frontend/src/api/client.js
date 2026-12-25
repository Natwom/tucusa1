import axios from 'axios'

// Strip any trailing slash so "https://x.com/" + "/auth/login" doesn't become "//auth/login".
const baseURL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '')

// 60s timeout: free hosts (e.g. Render) can take 30-60s to wake from sleep.
const api = axios.create({ baseURL, timeout: 60000 })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('tucusa_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

const RETRY_STATUS = [502, 503, 504]
const MAX_RETRIES = 2
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const cfg = err.config
    const status = err.response?.status

    if (status === 401) {
      localStorage.clear()
      sessionStorage.clear()
      if (!location.pathname.startsWith('/login')) location.replace('/login')
      return Promise.reject(err)
    }

    // Retry only safe GET requests, only on gateway errors or a dropped connection
    // (typical while the server is waking up). Never retry POST/PUT/DELETE.
    const isGet = (cfg?.method || 'get').toLowerCase() === 'get'
    const noResponse =
      !err.response && err.code !== 'ECONNABORTED' && err.code !== 'ETIMEDOUT' && err.code !== 'ERR_CANCELED'
    const retryable = isGet && (noResponse || RETRY_STATUS.includes(status))
    if (cfg && retryable && (cfg.__retries || 0) < MAX_RETRIES) {
      cfg.__retries = (cfg.__retries || 0) + 1
      await wait(1500 * cfg.__retries)
      return api(cfg)
    }
    return Promise.reject(err)
  }
)

// Wakes a sleeping backend in the background so the cold start overlaps with the
// time the user spends on the login page, instead of blocking the first real request.
export function wakeServer() {
  return axios.get(`${baseURL}/api/admin/health`, { timeout: 90000 }).catch(() => {})
}
wakeServer()

// Turns any axios error into a readable string (handles FastAPI 422 arrays too).
export function errMsg(err, fallback = 'Something went wrong.') {
  const d = err?.response?.data?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d)) return d.map((x) => x.msg).join(' ')
  if (err?.response?.data?.message) return err.response.data.message
  if (err?.code === 'ECONNABORTED')
    return 'The server took too long to respond. It may be waking up, so please try again in a moment.'
  if (err?.message === 'Network Error')
    return `Cannot reach the server at ${baseURL}. Check that the backend is awake and VITE_API_URL / CORS_ORIGINS are correct.`
  return fallback
}

export default api