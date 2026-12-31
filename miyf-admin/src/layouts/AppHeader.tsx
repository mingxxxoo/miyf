import { useEffect, useMemo, useState } from 'react'
import { orderApi } from '@/modules/kitchen/api'
import { Avatar, Badge, Button, Dropdown, Empty, Input, Layout, List, Modal, Popover, Typography } from '@/ui/controls'
import { AppearanceTools } from '@/ui/Appearance'
import type { MenuProps } from 'antd'
import {
  BellOutlined,
  DownOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SearchOutlined,
  UserOutlined
} from '@ant-design/icons'

const { Header } = Layout

export type HeaderSearchItem = {
  path: string
  label: string
  group: string
}

export type AppHeaderProps = {
  mode: 'business' | 'system'
  collapsed: boolean
  onToggleCollapse?: () => void
  canSearchOrders?: boolean
  userName?: string
  avatar?: string
  userMenu: MenuProps
  searchItems?: HeaderSearchItem[]
  onSearchNavigate?: (path: string) => void
  unreadCount?: number
  notifications?: { id: string; title: string; time?: string }[]
  onOpenNotifications?: () => void
}

/** 顶栏：折叠 + 面包屑 + 搜索/通知 + 用户菜单。 */
export default function AppHeader({
  collapsed,
  onToggleCollapse,
  canSearchOrders,
  userName,
  avatar,
  userMenu,
  searchItems = [],
  onSearchNavigate,
  unreadCount = 0,
  notifications = [],
  onOpenNotifications
}: AppHeaderProps) {
  const [keyword, setKeyword] = useState('')
  const [open, setOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const searchHint = canSearchOrders ? '搜索功能、预约' : '搜索功能'
  const toggleLabel = collapsed ? '展开侧栏' : '收起侧栏'
  const [orders, setOrders] = useState<HeaderSearchItem[]>([])
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  useEffect(() => {
    setOrders([])
    if (!open || !keyword.trim() || !canSearchOrders) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      orderApi
        .page({ page: 1, pageSize: 5, keyword: keyword.trim() })
        .then((result) => {
          if (!cancelled)
            setOrders(
              result.records.map((order) => ({
                path: '/kitchen/orders/' + order.id,
                label: order.orderNo,
                group: order.userNickname || '预约'
              }))
            )
        })
        .catch(() => {
          if (!cancelled) setOrders([])
        })
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, keyword, canSearchOrders])
  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return searchItems.slice(0, 8)
    return searchItems
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          (i.path === '/kitchen/ingredients' && '默认食材'.includes(q)) ||
          i.group.toLowerCase().includes(q) ||
          i.path.toLowerCase().includes(q)
      )
      .slice(0, 12)
  }, [keyword, searchItems])

  const searchPanel = (
    <div className="app-header-search-panel">
      {filtered.length || orders.length ? (
        <List
          size="small"
          dataSource={[...filtered, ...orders]}
          renderItem={(item) => (
            <List.Item
              className="app-header-search-item"
              onClick={() => {
                onSearchNavigate?.(item.path)
                setOpen(false)
                setKeyword('')
              }}
            >
              <List.Item.Meta
                title={item.label}
                description={<Typography.Text type="secondary">{item.group}</Typography.Text>}
              />
            </List.Item>
          )}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="无匹配页面" />
      )}
    </div>
  )

  const notifyPanel = (
    <div className="app-header-notify-panel">
      {notifications.length ? (
        <List
          size="small"
          dataSource={notifications}
          renderItem={(n) => (
            <List.Item>
              <List.Item.Meta title={n.title} description={n.time || '—'} />
            </List.Item>
          )}
          footer={
            onOpenNotifications ? <Typography.Link onClick={onOpenNotifications}>查看全部</Typography.Link> : null
          }
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无通知" />
      )}
    </div>
  )

  return (
    <Header className="admin-header app-header">
      <Button
        type="text"
        className="app-header-trigger mobile-menu-trigger"
        title={toggleLabel}
        aria-label={toggleLabel}
        aria-expanded={!collapsed}
        onClick={onToggleCollapse}
        icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
      />
      <div className="app-header-right">
        <Button
          type="text"
          aria-label="搜索"
          className="global-find"
          icon={<SearchOutlined />}
          onClick={() => setOpen(true)}
        >
          <span>{searchHint}</span>
          <kbd>Ctrl K</kbd>
        </Button>
        <Modal
          title="全局搜索"
          open={open}
          onCancel={() => {
            setOpen(false)
            setKeyword('')
          }}
          footer={null}
          afterOpenChange={(v) => {
            if (v) document.getElementById('global-query')?.focus()
          }}
        >
          <Input
            allowClear
            id="global-query"
            prefix={<SearchOutlined />}
            placeholder={searchHint}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          {searchPanel}
        </Modal>
        <AppearanceTools />
        {onOpenNotifications ? (
          <Popover trigger="click" placement="bottomRight" content={notifyPanel} overlayClassName="app-header-popover">
            <Button
              type="text"
              className="app-header-trigger"
              title="通知"
              aria-label={unreadCount ? `通知，${unreadCount} 条未读` : '通知'}
              icon={
                <Badge count={unreadCount} size="small" offset={[1, 0]}>
                  <BellOutlined />
                </Badge>
              }
            />
          </Popover>
        ) : null}
        <Dropdown
          menu={userMenu}
          placement="bottomRight"
          trigger={['hover', 'click']}
          autoFocus
          open={accountOpen}
          onOpenChange={setAccountOpen}
        >
          <button
            type="button"
            className="app-header-user"
            aria-haspopup="menu"
            aria-expanded={accountOpen}
            aria-label={`${userName || '管理员'}账户菜单`}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setAccountOpen(true)
              }
            }}
          >
            <Avatar size={33} icon={<UserOutlined />} src={avatar} />
            <Typography.Text className="app-header-username">{userName || '管理员'}</Typography.Text>
            <DownOutlined className="account-arrow" />
          </button>
        </Dropdown>
      </div>
    </Header>
  )
}
