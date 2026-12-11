import axios from 'axios'

const api = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, ''),
  timeout: 12000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('labpulse-token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) window.dispatchEvent(new Event('labpulse:auth-expired'))
    return Promise.reject(error)
  },
)

export function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Something went wrong.'
}

export default api
