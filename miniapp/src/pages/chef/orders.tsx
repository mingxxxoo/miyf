import {Button, ScrollView, Text, View} from '@tarojs/components'
import Taro, {useDidShow, useRouter} from '@tarojs/taro'
import {useMemo, useRef, useState} from 'react'
import Loading from '@/components/Loading'
import {type ChefOrder, fetchChefOrders, updateChefOrderStatus} from '@/api/kitchen'
import ChefRecentOrderCard from '@/components/ChefRecentOrderCard'
import EmptyState from '@/components/EmptyState'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import {useChefWorkbench} from '@/hooks/useChefWorkbench'
import {prefetchChefWxSubscribeConfig, requestChefOrderSubscribe} from '@/utils/wxSubscribe'
import './chef.scss'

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

export default function ChefOrdersPage() {
  useChefWorkbench()
  const {status} = useRouter().params
  const [tab, setTab] = useState(TABS.find(t => t.key === status)?.key || 'ALL')
  const selected = useRef(tab)
  const requestId = useRef(0)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [list, setList] = useState<ChefOrder[]>([])
  const [allForSum, setAllForSum] = useState<ChefOrder[]>([])
  const [actingId, setActingId] = useState<string | null>(null)

  const sums = useMemo(() => {
    const pending = allForSum.filter((o) => o.status === 'PENDING').length
    const preparing = allForSum.filter((o) => o.status === 'PREPARING').length
    const ready = allForSum.filter((o) => o.status === 'READY').length
    return { pending, preparing, ready }
  }, [allForSum])

  const load = async () => {
    const filter = selected.current
    const id = ++requestId.current
    setLoading(true)
    setFailed(false)
    try {
      const [page, allPage] = await Promise.all([
        fetchChefOrders(filter === 'ALL' ? undefined : filter),
        filter === 'ALL' ? null : fetchChefOrders().catch(() => null)
      ])
      if (id !== requestId.current) return
      setList(page.records || [])
      if (filter === 'ALL') setAllForSum(page.records || [])
      else if (allPage) setAllForSum(allPage.records || [])
    } catch {
      if (id === requestId.current) setFailed(true)
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }

  useDidShow(() => {
    void prefetchChefWxSubscribeConfig()
    void load()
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
    selected.current = key
    setTab(key)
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
    <View className='chef-page'>
      <View className='chef-page__svc-switch'>
        <ServiceSwitcher compact activeKey='chef' className='chef-page__switch' />
      </View>
      <View className='chef-page__hero'>
        <Text className='chef-page__title'>处理预约</Text>
        <Text className='chef-page__sub'>确认 → 备餐 → 取餐 → 完成。确认前可先开启订阅提醒。</Text>
        <View className='chef-page__hero-actions'>
          <Button className='chef-page__btn-ghost' size='mini' onClick={enableNotify}>
            开启新预约提醒
          </Button>
        </View>
      </View>

      <View className='chef-page__sum-strip'>
        <View className='chef-page__sum-cell chef-page__sum-cell--warn' onClick={() => switchTab('PENDING')}>
          <Text className='chef-page__sum-num'>{sums.pending}</Text>
          <Text className='chef-page__sum-label'>待确认</Text>
        </View>
        <View className='chef-page__sum-cell chef-page__sum-cell--cook' onClick={() => switchTab('PREPARING')}>
          <Text className='chef-page__sum-num'>{sums.preparing}</Text>
          <Text className='chef-page__sum-label'>备餐中</Text>
        </View>
        <View className='chef-page__sum-cell chef-page__sum-cell--ok' onClick={() => switchTab('READY')}>
          <Text className='chef-page__sum-num'>{sums.ready}</Text>
          <Text className='chef-page__sum-label'>待取餐</Text>
        </View>
      </View>

      <ScrollView scrollX className='chef-page__tabs'>
        <View className='chef-page__tabs-inner'>
          {TABS.map((t) => (
            <Text
              key={t.key}
              className={`chef-page__tab ${tab === t.key ? 'chef-page__tab--on' : ''}`}
              onClick={() => switchTab(t.key)}
            >
              {t.label}
            </Text>
          ))}
        </View>
      </ScrollView>

      {loading ? <Loading text='正在读取预约…' /> : failed ? (
        <EmptyState title='预约加载失败' actionText='重试' onAction={() => void load()} />
      ) : list.length === 0 ? (
        <View className='chef-page__empty'>
          <EmptyState title='暂无预约' description='食客下单后会出现在这里' />
        </View>
      ) : (
        <View className='chef-page__book-list'>
          {list.map((o) => (
            <ChefRecentOrderCard
              key={o.id}
              order={o}
              showFlow
              acting={actingId === o.id}
              onAdvance={(ord) => void advance(ord)}
              onReject={rejectOrder}
            />
          ))}
        </View>
      )}
    </View>
  )
}
