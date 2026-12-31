import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { MoreOutlined, ReloadOutlined } from '@ant-design/icons'
import { Button, Dropdown, type MenuProps, Tabs } from '@/ui/controls'
import { LABEL_MAP } from '@/ui/Breadcrumbs'

const MAX_TABS = 15

export default function WorkspaceTabs({
  home,
  refresh,
  leaves
}: {
  home?: string
  refresh: () => void
  leaves: string[]
}) {
  const { pathname, search, hash } = useLocation()
  const active = pathname + search + hash
  const navigate = useNavigate()
  const [paths, setPaths] = useState([active])
  useEffect(
    () =>
      setPaths((previous) => {
        const allowed = (key: string) =>
          key === home || leaves.some((path) => key.split(/[?#]/)[0] === path || key.startsWith(path + '/'))
        const next = previous.filter(allowed).map((key) => (key.split('#')[0] === active.split('#')[0] ? active : key))
        if (!next.includes(active)) next.push(active)
        return next.slice(-MAX_TABS)
      }),
    [active, home, leaves]
  )
  const keep = (next: string[], fallback?: string) => {
    const remaining = next.length ? next : [home || active]
    setPaths(remaining)
    if (!remaining.includes(active)) navigate(fallback ?? remaining[0])
  }
  const close = (key: string) => {
    const index = paths.indexOf(key)
    if (index >= 0)
      keep(
        paths.filter((path) => path !== key),
        paths[index - 1]
      )
  }
  const canClose = (key: string) => paths.length > 1 || (!!home && home !== key)
  const menuFor = (key: string): MenuProps => {
    const index = paths.indexOf(key)
    // 菜单通过 Portal 渲染，点击事件仍会冒泡到原标签并触发路由切换。
    return {
      onClick: ({ domEvent }) => domEvent.stopPropagation(),
      items: [
        { key: 'current', label: '关闭当前', disabled: !canClose(key), onClick: () => close(key) },
        { key: 'left', label: '关闭左侧', disabled: index <= 0, onClick: () => keep(paths.slice(index), key) },
        {
          key: 'right',
          label: '关闭右侧',
          disabled: index < 0 || index === paths.length - 1,
          onClick: () => keep(paths.slice(0, index + 1), key)
        },
        { key: 'others', label: '关闭其他', disabled: paths.length <= 1, onClick: () => keep([key]) },
        { key: 'all', label: '关闭全部', disabled: !canClose(key), onClick: () => keep([]) }
      ]
    }
  }
  return (
    <Tabs
      className="workspace-tabs"
      type="editable-card"
      size="small"
      hideAdd
      activeKey={active}
      onChange={navigate}
      onEdit={(key, action) => {
        if (action === 'remove') close(String(key))
      }}
      items={paths.map((key) => {
        const parts = key.split(/[?#]/)[0].split('/')
        const tail = parts.pop()!
        const title =
          tail === 'overview'
            ? parts.includes('health')
              ? '健康概览'
              : '系统概览'
            : key.startsWith('/system/users')
              ? '后台用户'
              : LABEL_MAP[tail] || (LABEL_MAP[parts.pop()!] || '详情') + ' · ' + tail
        const label = (
          <Dropdown trigger={['contextMenu']} menu={menuFor(key)}>
            <span className="workspace-tab-label">{title}</span>
          </Dropdown>
        )
        return { key, label, closable: canClose(key) }
      })}
      tabBarExtraContent={
        <>
          <Button type="text" title="刷新" icon={<ReloadOutlined />} onClick={refresh} />
          <Dropdown trigger={['click']} menu={menuFor(active)}>
            <Button type="text" aria-label="操作" icon={<MoreOutlined />} />
          </Dropdown>
        </>
      }
    />
  )
}
