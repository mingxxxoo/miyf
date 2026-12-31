import { create } from 'zustand'

import { useAuthStore } from './authStore'

interface PermissionState {
  permissions: string[]

  setPermissions: (permissions: string[]) => void

  hasPermission: (code: string) => boolean

  hasAnyPermission: (codes: string[]) => boolean

  clearPermissions: () => void
}

function resolvePermissions(local: string[]): string[] {
  if (local.length) return local

  return useAuthStore.getState().permissions || []
}

export function createPermissionChecks(permissions: string[]) {
  const all = permissions.includes('*')
  const hasPermission = (code: string) => all || permissions.includes(code)
  return { hasPermission, hasAnyPermission: (codes: string[]) => all || codes.some(hasPermission) }
}

export const usePermissionStore = create<PermissionState>((set, get) => ({
  permissions: [],

  setPermissions: (permissions) => {
    useAuthStore.getState().setPermissions(permissions)

    set({ permissions })
  },

  hasPermission: (code) => createPermissionChecks(resolvePermissions(get().permissions)).hasPermission(code),

  hasAnyPermission: (codes) => createPermissionChecks(resolvePermissions(get().permissions)).hasAnyPermission(codes),

  clearPermissions: () => {
    useAuthStore.getState().setPermissions([])

    set({ permissions: [] })
  }
}))
