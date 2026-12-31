import { Layout, Menu } from '@/ui/controls'
import type { MenuProps } from 'antd'
import { useEffect, useRef, useState } from 'react'

const { Sider } = Layout

export type AppSidebarProps = {
  mode: 'business' | 'system'
  collapsed: boolean
  onCollapse?: (v: boolean) => void
  selectedKey?: string
  openKeys?: string[]
  onOpenKeysChange?: (keys: string[]) => void
  items: MenuProps['items']
  onNavigate: (path: string) => void
}

/** 侧栏：品牌 + 分组导航，业务/系统均支持收缩。 */
export default function AppSidebar({
  collapsed,
  onCollapse,
  selectedKey,
  openKeys,
  onOpenKeysChange,
  items,
  onNavigate
}: AppSidebarProps) {
  const [width, setWidth] = useState(window.innerWidth)
  const hideTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(hideTimer.current), [])
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const mobile = width <= 960
  useEffect(() => {
    onCollapse?.(mobile)
  }, [mobile, onCollapse])
  useEffect(() => {
    if (!mobile || collapsed) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCollapse?.(true)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [mobile, collapsed, onCollapse])
  const go = (path: string) => {
    if (mobile) onCollapse?.(true)
    onNavigate(path)
  }
  return (
    <>
      {mobile && !collapsed && (
        <button aria-label="收起侧栏" className="sidebar-mask" onClick={() => onCollapse?.(true)} />
      )}
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={onCollapse}
        trigger={null}
        width={mobile ? 215 : width <= 1200 ? 190 : 218}
        collapsedWidth={mobile ? 0 : 76}
        className="admin-sider app-sidebar"
      >
        <button className="admin-logo" onClick={() => go('/dashboard')} aria-label="miyf 运营概览">
          <span className="admin-logo-icon">
            <svg
              width="25"
              height="25"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 12h20a10 10 0 0 1-20 0ZM8 8q-2-2 0-4M13 8q-2-3 0-6M18 8q-2-2 0-4" />
            </svg>
          </span>
          {!collapsed && 'miyf'}
        </button>
        <Menu
          onScroll={({ currentTarget }) => {
            currentTarget.classList.add('is-scrolling')
            window.clearTimeout(hideTimer.current)
            hideTimer.current = window.setTimeout(() => currentTarget.classList.remove('is-scrolling'), 200)
          }}
          mode="inline"
          selectedKeys={selectedKey ? [selectedKey] : []}
          openKeys={collapsed ? undefined : openKeys}
          onOpenChange={(keys) => onOpenKeysChange?.(keys as string[])}
          items={items}
          onClick={({ key }) => {
            if (typeof key === 'string' && key.startsWith('/')) go(key)
          }}
          style={{ border: 'none' }}
        />
      </Sider>
    </>
  )
}
