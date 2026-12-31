import { authApi } from '@/api'
import { getToken } from '@/api/http'
import { fetchMyMenus } from '@/modules/iam/api'
import { useAuthStore } from './authStore'
import { useMenuStore } from './menuStore'
import { usePermissionStore } from './permissionStore'

let running: Promise<void> | undefined
let pending = false

/** 合并并发请求，变更发生在同步期间时再取一次最新授权。 */
export function syncAuthority(): Promise<void> {
  if (running) {
    pending = true
    return running
  }
  running = (async () => {
    do {
      pending = false
      const token = getToken()
      if (!token || token !== useAuthStore.getState().token) return
      const result = await authApi.me()
      const auth = useAuthStore.getState()
      if (token !== getToken() || token !== auth.token || !auth.user) continue
      auth.setUser({ ...auth.user, roles: result.user.roles })
      usePermissionStore.getState().setPermissions(result.permissions ?? [])
      try {
        const menus = await fetchMyMenus()
        if (token === getToken()) useMenuStore.getState().setMenus(menus)
      } catch (error) {
        if (token === getToken()) useMenuStore.getState().clear()
        throw error
      }
    } while (pending)
  })().finally(() => {
    running = undefined
  })
  return running
}
