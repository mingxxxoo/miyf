import { Button, Text, View } from '@tarojs/components'
import Taro, { useReachBottom } from '@tarojs/taro'
import { useRef, useState } from 'react'
import Loading from '@/components/Loading'
import { type ChefOrder, fetchChefOrders, fetchChefWorkbenchSummary, updateChefOrderStatus } from '@/api/kitchen'
import ChefRecentOrderCard from '@/components/ChefRecentOrderCard'
import EmptyState from '@/components/EmptyState'
import MiniIcon from '@/components/MiniIcon'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import { useChefPageLoad } from '@/hooks/useChefPageLoad'
import { prefetchChefWxSubscribeConfig, requestChefOrderSubscribe } from '@/utils/wxSubscribe'
import './chef.scss'

const PAGE_SIZE = 10
const TABS: { key: string; label: string }[] = [
  { key: 'ALL', label: '全部' },
  { key: 'PENDING', label: '待确认' },
  { key: 'CONFIRMED', label: '已确认' },
  { key: 'PREPARING', label: '备餐中' },
  { key: 'READY', label: '待取餐' },
  { key: 'COMPLETED', label: '已完成' },
  { key: 'CANCELLED', label: '已取消' }
]

const NEXT: Record<string, { status: string; label: string }> = {
  PENDING: { status: 'CONFIRMED', label: '确认预约' },
  CONFIRMED: { status: 'PREPARING', label: '开始备餐' },
  PREPARING: { status: 'READY', label: '可以取餐' },
  READY: { status: 'COMPLETED', label: '完成' }
}

export default function ChefOrders({ status }: { status?: string }) {
  const [tab, setTab] = useState(TABS.find((t) => t.key === status)?.key || 'ALL')
  const selected = useRef(tab)
  const requestId = useRef(0)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [list, setList] = useState<ChefOrder[]>([])
  const [sums, setSums] = useState<{ pending: number; preparing: number; ready: number } | null>(null)
  const nextPage = useRef(0)
  const [more, setMore] = useState<'idle' | 'loading' | 'failed' | 'end'>('idle')
  const [actingId, setActingId] = useState<string | null>(null)

  const load = async (append = false) => {
    const pageNo = append ? nextPage.current : 1
    if (!pageNo) return
    // 请求期间锁定触底加载，切换状态时仍可立即发起新的首屏请求。
    nextPage.current = 0
    const filter = selected.current
    const id = append ? requestId.current : ++requestId.current
    if (append) {
      setMore('loading')
    } else {
      setLoading(true)
      setFailed(false)
      void fetchChefWorkbenchSummary()
        .then((summary) => {
          if (id === requestId.current) {
            setSums({ pending: summary.pendingOrders, preparing: summary.preparingOrders, ready: summary.readyOrders })
          }
        })
        .catch(() => {
          if (id === requestId.current) setSums(null)
        })
    }
    try {
      const page = await fetchChefOrders(filter === 'ALL' ? undefined : filter, pageNo, PAGE_SIZE)
      if (id !== requestId.current) return
      const records = page.records || []
      setList((prev) => {
        if (!append) return records
        const seen = new Set(prev.map((order) => order.id))
        return prev.concat(records.filter((order) => !seen.has(order.id)))
      })
      const hasMore = records.length > 0 && pageNo * PAGE_SIZE < page.total
      nextPage.current = hasMore ? pageNo + 1 : 0
      setMore(hasMore ? 'idle' : 'end')
    } catch {
      if (id !== requestId.current) return
      if (append) {
        nextPage.current = pageNo
        setMore('failed')
      } else {
        setFailed(true)
      }
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }

  useChefPageLoad(() => {
    void prefetchChefWxSubscribeConfig()
    return load()
  })

  useReachBottom(() => {
    if (more === 'idle') void load(true)
  })

  const enableNotify = () => {
    void requestChefOrderSubscribe().then((ok) => {
      Taro.showToast({
        title: ok ? '已开启新预约提醒' : '未获得提醒授权',
        icon: 'none'
      })
    })
  }

  const switchTab = (key: string) => {
    if (selected.current === key && !failed) return
    selected.current = key
    setTab(key)
    Taro.pageScrollTo({ scrollTop: 0, duration: 0 })
    void load()
  }

  const advance = async (order: ChefOrder) => {
    const next = NEXT[order.status]
    if (!next || actingId) return
    setActingId(order.id)
    try {
      await updateChefOrderStatus(order.id, next.status)
      Taro.showToast({ title: next.label + '成功', icon: 'success' })
      await load()
    } catch (err) {
      Taro.showToast({
        title: err instanceof Error ? err.message : '操作失败',
        icon: 'none'
      })
    } finally {
      setActingId(null)
    }
  }

  const rejectOrder = (order: ChefOrder) => {
    if (actingId) return
    Taro.showModal({
      title: '拒绝预约',
      content: `确认拒绝「${order.userNickname || '食客'}」的预约？`,
      success: async (res) => {
        if (!res.confirm) return
        setActingId(order.id)
        try {
          await updateChefOrderStatus(order.id, 'CANCELLED')
          Taro.showToast({ title: '已拒绝', icon: 'success' })
          await load()
        } catch (err) {
          Taro.showToast({
            title: err instanceof Error ? err.message : '操作失败',
            icon: 'none'
          })
        } finally {
          setActingId(null)
        }
      }
    })
  }

  return (
    <View className="chef-page chef-orders">
      <View className="chef-orders__toolbar">
        <ServiceSwitcher compact activeKey="chef" />
        <Button className="chef-orders__notify" onClick={enableNotify}>
          <MiniIcon name="bell" tone="pine" size="sm" />
          <Text>开启预约提醒</Text>
        </Button>
      </View>

      <View className="chef-orders__summary">
        {[
          { key: 'PENDING', label: '待确认', count: sums?.pending },
          { key: 'PREPARING', label: '备餐中', count: sums?.preparing },
          { key: 'READY', label: '待取餐', count: sums?.ready }
        ].map((item) => (
          <View key={item.key} className="chef-orders__metric" ariaRole="button" onClick={() => switchTab(item.key)}>
            <Text className="chef-orders__count">{item.count ?? '—'}</Text>
            <Text>{item.label}</Text>
          </View>
        ))}
      </View>

      <View className="chef-orders__tabs">
        {TABS.map((t) => (
          <View
            key={t.key}
            ariaRole="button"
            className={`chef-orders__tab${tab === t.key ? ' is-active' : ''}`}
            onClick={() => switchTab(t.key)}
          >
            {t.label}
          </View>
        ))}
      </View>

      {loading ? (
        <Loading text="正在读取预约…" />
      ) : failed ? (
        <EmptyState title="预约加载失败" actionText="重试" onAction={() => void load()} />
      ) : list.length === 0 ? (
        <View className="chef-page__empty">
          <EmptyState
            title={tab === 'ALL' ? '暂无预约' : `暂无${TABS.find((t) => t.key === tab)?.label}的预约`}
            description={tab === 'ALL' ? '食客下单后会出现在这里' : '可以切换其他状态查看预约'}
          />
        </View>
      ) : (
        <View className="chef-page__book-list">
          {list.map((o) => (
            <ChefRecentOrderCard
              key={o.id}
              order={o}
              showFlow={Boolean(NEXT[o.status])}
              acting={actingId === o.id}
              onAdvance={(ord) => void advance(ord)}
              onReject={rejectOrder}
            />
          ))}
          <View
            className="chef-page__order-footer"
            onClick={() => {
              if (more === 'failed' || more === 'idle') void load(true)
            }}
          >
            {more === 'failed'
              ? '加载失败，点击重试'
              : more === 'loading'
                ? '正在加载…'
                : more === 'end'
                  ? '已显示全部预约'
                  : '加载更多预约'}
          </View>
        </View>
      )}
    </View>
  )
}
