import { useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Layout } from '@/ui/controls'
import { LABEL_MAP } from '@/ui/Breadcrumbs'
import WorkspaceTabs from './WorkspaceTabs'
import type { MenuProps } from 'antd'
import * as Icons from '@ant-design/icons'
import { ArrowLeftOutlined, LogoutOutlined, SettingOutlined } from '@ant-design/icons'
import type { MenuTreeNode } from '@/modules/iam/api'
import { syncAuthority } from '@/stores/syncAuthority'
import { sysNotificationApi } from '@/modules/system/api'
import { useAuthStore } from '@/stores/authStore'
import { createPermissionChecks, usePermissionStore } from '@/stores/permissionStore'
import { useMenuStore } from '@/stores/menuStore'
import AppHeader from '@/layouts/AppHeader'
import AppSidebar from '@/layouts/AppSidebar'
import { buildSystemMenuItems, systemLeafKeys, systemSearchCandidates } from '@/layouts/systemMenus'

const { Content } = Layout
const catalogPath = '/kitchen/ingredients'
const catalogPermission = 'kitchen:admin:ingredient:manage'

/** 兼容尚未下发基础食材菜单的旧菜单树，保留其他菜单的相对顺序。 */
function kitchenMenus(tree: MenuTreeNode[], allowed: boolean): MenuTreeNode[] {
  const kitchen =
    tree.find((node) => node.path === '/kitchen') ??
    tree.find((node) => node.children?.some((child) => child.path?.startsWith('/kitchen/')))
  const children = kitchen?.children ?? []
  const entry = children.find((node) => node.path === catalogPath)
  const items = children.filter((node) => node.path !== catalogPath && node.path !== '/system/ingredients')
  if (allowed) {
    const dishes = items.findIndex((node) => node.path === '/kitchen/dishes')
    const comments = items.findIndex((node) => node.path === '/kitchen/comments')
    const index = dishes >= 0 ? dishes + 1 : comments >= 0 ? comments : items.length
    items.splice(
      index,
      0,
      entry ?? {
        id: catalogPath,
        name: '基础食材',
        path: catalogPath,
        permissionCode: catalogPermission
      }
    )
  }
  const result = tree.filter((node) => node.path !== catalogPath && node.path !== '/system/ingredients')
  if (!kitchen && allowed) {
    result.push({ id: '/kitchen', path: '/kitchen', name: '厨房管理', icon: 'CoffeeOutlined', children: items })
  }
  return result
    .filter((node) => node !== kitchen || items.length > 0)
    .map((node) => (node === kitchen ? { ...node, children: items } : node))
}

function isSystemAdmin(roles?: string[], permissions?: string[]) {
  if (roles?.includes('SUPER_ADMIN') || roles?.includes('SYSTEM_ADMIN')) return true
  if (permissions?.includes('*') || permissions?.includes('sys:settings:view')) return true
  return false
}

function resolveIcon(name?: string) {
  if (!name) return undefined
  const Comp = (Icons as Record<string, unknown>)[name] as React.ComponentType | undefined
  return Comp ? <Comp /> : undefined
}

function toMenuItems(nodes: MenuTreeNode[]): MenuProps['items'] {
  return nodes.map((node) => {
    const children = node.children?.length ? toMenuItems(node.children) : undefined
    return {
      key: node.path || String(node.id),
      icon: resolveIcon(node.icon),
      label: node.path ? (LABEL_MAP[node.path.split('/').pop()!] ?? node.name) : node.name,
      children: children?.length ? children : undefined
    }
  })
}

function collectLeafPaths(nodes: MenuTreeNode[], acc: string[] = []): string[] {
  for (const node of nodes) {
    if (node.children?.length) collectLeafPaths(node.children, acc)
    else if (node.path) acc.push(node.path)
  }
  return acc
}

export type AppShellProps = {
  mode: 'business' | 'system'
}

/**
 * 统一后台壳：业务动态菜单 / 系统管理中心静态分组菜单。
 */
export default function AppShell({ mode }: AppShellProps) {
  const [revision, refresh] = useState(0)
  const [collapsed, setCollapsed] = useState(false)
  const menuTree = useMenuStore((s) => s.tree)
  const [openKeys, setOpenKeys] = useState<string[]>([])
  const [inboxPreview, setInboxPreview] = useState<{ id: string; title: string; time?: string }[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const permissions = usePermissionStore((s) => s.permissions)
  const authPermissions = useAuthStore((s) => s.permissions)
  const effectivePermissions = permissions.length ? permissions : authPermissions
  const { hasPermission, hasAnyPermission } = useMemo(
    () => createPermissionChecks(effectivePermissions),
    [effectivePermissions]
  )
  const clearPermissions = usePermissionStore((s) => s.clearPermissions)
  const clearMenus = useMenuStore((s) => s.clear)
  const sysAdmin = isSystemAdmin(user?.roles, effectivePermissions)

  useEffect(() => {
    const sync = () => {
      void syncAuthority().catch(() => clearMenus())
    }
    sync()
    window.addEventListener('focus', sync)
    window.addEventListener('miyf:authority-change', sync)
    return () => {
      window.removeEventListener('focus', sync)
      window.removeEventListener('miyf:authority-change', sync)
    }
  }, [location.pathname, clearMenus])

  const canReadInbox = hasAnyPermission(['sys:notify:list', 'sys:notify:send'])
  useEffect(() => {
    if (!canReadInbox) {
      setInboxPreview([])
      setUnreadCount(0)
      return
    }
    const userKey = user?.username || user?.id
    if (!userKey) return
    let cancelled = false
    sysNotificationApi
      .listInbox(userKey, 8)
      .then((list) => {
        if (cancelled) return
        setInboxPreview(
          list.map((i) => ({
            id: i.id,
            title: i.title,
            time: i.createTime
          }))
        )
        setUnreadCount(list.filter((i) => !i.read).length)
      })
      .catch(() => {
        if (!cancelled) {
          setInboxPreview([])
          setUnreadCount(0)
        }
      })
    return () => {
      cancelled = true
    }
  }, [mode, user?.username, user?.id, canReadInbox])

  const canManageCatalog = hasPermission(catalogPermission)
  const businessTree = useMemo(() => kitchenMenus(menuTree, canManageCatalog), [menuTree, canManageCatalog])
  const businessItems = useMemo(() => toMenuItems(businessTree), [businessTree])
  const businessLeaves = useMemo(() => collectLeafPaths(businessTree), [businessTree])
  const systemItems = useMemo(
    () => buildSystemMenuItems(hasPermission, hasAnyPermission),
    [hasPermission, hasAnyPermission]
  )
  const systemLeaves = useMemo(() => systemLeafKeys(hasPermission, hasAnyPermission), [hasPermission, hasAnyPermission])
  const searchItems = useMemo(
    () => [
      ...businessLeaves.map((path) => ({
        path,
        label: LABEL_MAP[path.split('/').pop()!] ?? path,
        group: LABEL_MAP[path.split('/')[1]] ?? '工作台'
      })),
      ...(businessLeaves.includes(catalogPath)
        ? [{ path: catalogPath + '#icons', label: '食材图标', group: '厨房管理' }]
        : []),
      ...(sysAdmin || mode === 'system' ? systemSearchCandidates(hasPermission, hasAnyPermission) : [])
    ],
    [businessLeaves, sysAdmin, mode, hasPermission, hasAnyPermission]
  )

  const leafPaths = mode === 'business' ? businessLeaves : systemLeaves
  const items = mode === 'business' ? businessItems : systemItems
  const selectedKey =
    leafPaths
      .filter((p) => location.pathname === p || location.pathname.startsWith(`${p}/`))
      .sort((a, b) => b.length - a.length)[0] ?? (mode === 'business' ? '/dashboard' : leafPaths[0])

  useEffect(() => {
    if (!selectedKey || collapsed) return
    const parents = (nodes: MenuProps['items'], keys: string[]): string[] | undefined => {
      for (const node of nodes ?? []) {
        if (!node) continue
        if (node.key === selectedKey) return keys
        if ('children' in node && node.children) {
          const path = parents(node.children, [...keys, String(node.key)])
          if (path) return path
        }
      }
    }
    const path = parents(items, [])
    if (path?.length) setOpenKeys((previous) => Array.from(new Set([...previous, ...path])))
  }, [selectedKey, items, collapsed])

  const handleLogout = () => {
    logout()
    clearPermissions()
    clearMenus()
    navigate('/login')
  }

  const userMenu: MenuProps = {
    items: [
      ...(mode === 'system'
        ? [
            {
              key: 'business',
              icon: <ArrowLeftOutlined />,
              label: '返回业务管理',
              onClick: () => navigate('/dashboard')
            }
          ]
        : []),
      ...(mode === 'business' && sysAdmin
        ? [
            {
              key: 'system',
              icon: <SettingOutlined />,
              label: '系统管理中心',
              onClick: () => navigate('/system/overview')
            },
            { type: 'divider' as const }
          ]
        : []),
      {
        key: 'logout',
        icon: <LogoutOutlined />,
        label: '退出登录',
        onClick: handleLogout
      }
    ]
  }

  return (
    <Layout className="app-shell" style={{ minHeight: '100vh' }}>
      <AppSidebar
        mode={mode}
        collapsed={collapsed}
        onCollapse={setCollapsed}
        selectedKey={selectedKey}
        openKeys={openKeys}
        onOpenKeysChange={setOpenKeys}
        items={items}
        onNavigate={navigate}
      />
      <Layout className={`admin-workspace workspace-${mode}`}>
        <AppHeader
          mode={mode}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((v) => !v)}
          canSearchOrders={hasPermission('kitchen:order:list')}
          userName={user?.nickname ?? user?.username}
          avatar={user?.avatar}
          userMenu={userMenu}
          searchItems={searchItems}
          onSearchNavigate={navigate}
          unreadCount={unreadCount}
          notifications={inboxPreview}
          onOpenNotifications={
            hasAnyPermission(['sys:notify:list', 'sys:notify:send'])
              ? () => navigate('/system/notifications')
              : undefined
          }
        />
        <WorkspaceTabs
          leaves={leafPaths}
          home={mode === 'system' ? systemLeaves[0] : '/dashboard'}
          refresh={() => refresh((v) => v + 1)}
        />
        <Content className="admin-content app-content">
          <div className="app-content-inner">
            <Outlet key={revision} />
          </div>
        </Content>
      </Layout>
    </Layout>
  )
}
