import axios from 'axios'
import { ElMessage } from 'element-plus'

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8999/api'

const apiClient = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json'
  }
})

apiClient.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const timeout = error.code === 'ECONNABORTED' || String(error.message || '').toLowerCase().includes('timeout')
    const status = error.response?.status
    const message = error.response?.data?.message
    const requestUrl = error.config?.url || ''
    const isAuthRequest = requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register')
    const silentError = Boolean(error.config?.silentError)

    if (status === 401 && !isAuthRequest) {
      ElMessage.error(message || '登录已过期，请重新登录')
      sessionStorage.removeItem('userInfo')
      sessionStorage.removeItem('token')
      sessionStorage.removeItem('isLoggedIn')
      window.location.href = '/login'
      return Promise.reject(error)
    }

    if (silentError) {
      return Promise.reject(error)
    }

    if (timeout) {
      ElMessage.error('请求超时，请稍后重试')
      return Promise.reject(error)
    }

    if (error.response) {
      ElMessage.error(message || '请求失败')
    } else if (error.request) {
      ElMessage.error('网络错误，无法连接到后端服务（请确认后端服务已启动）')
    } else {
      ElMessage.error('请求配置错误')
    }

    return Promise.reject(error)
  }
)

export default apiClient

