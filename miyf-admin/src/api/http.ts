import axios, { type AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
import type { ApiResult } from '@/types'

const TOKEN_KEY = 'miyf_admin_token'
const AUTH_STORAGE_KEY = 'miyf-auth-storage'
const LEGACY_TOKEN_KEY = 'ck_admin_token'
const LEGACY_AUTH_STORAGE_KEY = 'ck-auth-storage'

function migrateLegacyToken() {
  const current = localStorage.getItem(TOKEN_KEY)
  if (current) return
  const legacy = localStorage.getItem(LEGACY_TOKEN_KEY)
  if (legacy) {
    localStorage.setItem(TOKEN_KEY, legacy)
    localStorage.removeItem(LEGACY_TOKEN_KEY)
  }
}

migrateLegacyToken()

export const getToken = (): string | null => {
  migrateLegacyToken()
  return localStorage.getItem(TOKEN_KEY)
}

export const setToken = (token: string): void => {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.removeItem(LEGACY_TOKEN_KEY)
}

export const clearToken = (): void => {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(AUTH_STORAGE_KEY)
  localStorage.removeItem(LEGACY_TOKEN_KEY)
  localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY)
}

/** 切换账号后丢弃上一会话的响应，避免覆盖新页面或错误登出。 */
export function checkSession(authorization: unknown, expired = false): void {
  const token = getToken()
  if (authorization && authorization !== (token ? `Bearer ${token}` : null)) {
    throw new ApiError('登录状态已变更', 40100)
  }
  if (expired && token && authorization) {
    clearToken()
    if (window.location.pathname !== '/login') window.location.href = '/login'
  }
}

/** 带业务码与附加数据的 API 错误（登录风控等） */
export class ApiError extends Error {
  code: number
  data?: unknown

  constructor(message: string, code = -1, data?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.data = data
  }
}

const http = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

http.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error: AxiosError) => Promise.reject(error)
)

let authorityVersion = ''

/** 只处理当前会话的响应，同步请求本身不再触发同步。 */
function observeAuthority(response: import('axios').AxiosResponse<ApiResult<unknown>>) {
  const token = getToken()
  if (!token || response.config.headers.Authorization !== `Bearer ${token}`) return
  const version = response.headers['x-authority-version']
  const changed = version && version !== authorityVersion
  if (version) authorityVersion = version
  if (['/admin/auth/me', '/iam/me/menus'].includes(response.config.url || '')) return
  if (changed || response.status === 403 || response.data?.code === 40300) {
    window.dispatchEvent(new Event('miyf:authority-change'))
  }
}

http.interceptors.response.use(
  (response) => {
    observeAuthority(response)
    const body = response.data as ApiResult<unknown> | undefined
    checkSession(response.config.headers.Authorization, body?.code === 40100)
    if (body && typeof body === 'object' && body.code === 40100) {
      return Promise.reject(new ApiError(body.message || '未登录或登录已过期', 40100, body.data))
    }
    return response
  },
  (error: AxiosError<ApiResult<unknown>>) => {
    if (error.response) observeAuthority(error.response)
    const status = error.response?.status
    const body = error.response?.data
    const code = body?.code
    checkSession(error.config?.headers?.Authorization, status === 401 || code === 40100)
    if (body && typeof body === 'object' && 'code' in body && body.code !== 0) {
      return Promise.reject(new ApiError(body.message || '请求失败', body.code, body.data))
    }
    if (status === 403) {
      return Promise.reject(new ApiError('没有权限执行此操作', 403))
    }
    if (status && status >= 500) {
      return Promise.reject(new ApiError('服务暂时不可用，请稍后重试', status))
    }
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return Promise.reject(new ApiError('请求超时，请稍后重试', -1))
    }
    if (!error.response) {
      return Promise.reject(new ApiError('网络异常，请检查连接后重试', -1))
    }
    return Promise.reject(error)
  }
)

/** Unwrap ApiResult; throw when business code !== 0 */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await http.request<ApiResult<T>>(config)
  const body = response.data

  if (body && typeof body === 'object' && 'code' in body) {
    if (body.code !== 0) {
      throw new ApiError(body.message || '请求失败', body.code, body.data)
    }
    return body.data
  }

  return body as unknown as T
}

export function get<T>(url: string, params?: Record<string, unknown>) {
  return request<T>({ method: 'GET', url, params })
}

export function post<T>(url: string, data?: unknown) {
  return request<T>({ method: 'POST', url, data })
}

export function put<T>(url: string, data?: unknown) {
  return request<T>({ method: 'PUT', url, data })
}

export function del<T>(url: string, params?: Record<string, unknown>) {
  return request<T>({ method: 'DELETE', url, params })
}

export default http
