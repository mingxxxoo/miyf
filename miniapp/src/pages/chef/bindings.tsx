import { Button, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useRef, useState } from 'react'
import { approveBinding, type BindingVo, fetchChefBindings, rejectBinding, unbindBinding } from '@/api/kitchen'
import EmptyState from '@/components/EmptyState'
import Loading from '@/components/Loading'
import { pageRecords } from '@/types'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import { useChefWorkbench } from '@/hooks/useChefWorkbench'
import './chef.scss'

const STATUS_TEXT: Record<string, string> = {
  PENDING: '待确认',
  BOUND: '已绑定',
  REJECTED: '已拒绝',
  UNBOUND: '已解除'
}

export default function ChefBindingsPage() {
  useChefWorkbench()
  const [list, setList] = useState<BindingVo[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [actingId, setActingId] = useState<string | null>(null)
  const requestId = useRef(0)
  const acting = useRef(false)
  const [pendingOnly, setPendingOnly] = useState(false)
  const pending = list.filter((item) => item.status === 'PENDING')
  const visible = pendingOnly ? pending : list

  const load = async () => {
    const request = ++requestId.current
    setLoading(true)
    setFailed(false)
    try {
      const first = await fetchChefBindings()
      const records = [...pageRecords(first)]
      // 全部和待确认共用本地列表，不能漏掉第一页之后的申请。
      const pages = Math.ceil(first.total / (first.pageSize || 50))
      for (let page = 2; page <= pages && request === requestId.current; page++) {
        const rows = pageRecords(await fetchChefBindings(undefined, page))
        if (!rows.length) break
        records.push(...rows)
      }
      if (request === requestId.current) setList([...new Map(records.map((b) => [b.id, b])).values()])
    } catch {
      if (request === requestId.current) setFailed(true)
    } finally {
      if (request === requestId.current) setLoading(false)
    }
  }

  useDidShow(() => {
    void load()
  })

  const processBinding = async (id: string, action: () => Promise<unknown>) => {
    if (acting.current || loading) return
    acting.current = true
    setActingId(id)
    try {
      await action()
      await load()
    } catch {
      // 请求层已提示处理失败，保留当前列表供重试。
    } finally {
      acting.current = false
      setActingId(null)
    }
  }

  const unbind = async (b: BindingVo) => {
    const tip =
      b.status === 'PENDING'
        ? `取消「${b.dinerNickname || '食客'}」的待确认申请？`
        : `解除与「${b.dinerNickname || '食客'}」的绑定？有进行中的预约时无法解除。`
    const res = await Taro.showModal({ title: '确认', content: tip })
    if (!res.confirm) return
    await processBinding(b.id, async () => {
      await unbindBinding(b.id)
      Taro.showToast({ title: '已处理', icon: 'success' })
    })
  }

  return (
    <View className="chef-page">
      <View className="chef-page__svc-switch">
        <ServiceSwitcher compact activeKey="chef" />
      </View>
      <View className="chef-page__hero">
        <Text className="chef-page__title">食客申请</Text>
        <Text className="chef-page__sub">通过后对方即可浏览你的菜单并预约</Text>
      </View>
      <View className="chef-page__filter">
        <Text
          className={!pendingOnly ? 'chef-page__tab chef-page__tab--on' : 'chef-page__tab'}
          onClick={() => setPendingOnly(false)}
        >
          全部 {list.length}
        </Text>
        <Text
          className={pendingOnly ? 'chef-page__tab chef-page__tab--on' : 'chef-page__tab'}
          onClick={() => setPendingOnly(true)}
        >
          待确认 {pending.length}
        </Text>
      </View>
      {loading ? (
        <Loading text="正在读取食客申请…" />
      ) : failed ? (
        <EmptyState title="食客申请加载失败" actionText="重试" onAction={() => void load()} />
      ) : pendingOnly && !pending.length ? (
        <EmptyState title="没有待确认的申请" actionText="查看全部" onAction={() => setPendingOnly(false)} />
      ) : list.length === 0 ? (
        <View className="chef-page__empty">
          <EmptyState title="还没有申请" description="把邀请码发给食客后，申请会出现在这里" />
        </View>
      ) : (
        visible.map((b) => (
          <View key={b.id} className="chef-page__card">
            <Text className="chef-dish__name">{b.dinerNickname || '食客'}</Text>
            <Text className="chef-dish__desc">{STATUS_TEXT[b.status] || b.status}</Text>
            {b.rejectReason && <Text className="chef-dish__desc">原因：{b.rejectReason}</Text>}
            <View className="chef-page__actions">
              {b.status === 'PENDING' && !b.ownerSelf && (
                <>
                  <Button
                    className="chef-page__action"
                    size="mini"
                    disabled={actingId !== null}
                    onClick={() => void processBinding(b.id, () => approveBinding(b.id))}
                  >
                    通过
                  </Button>
                  <Button
                    className="chef-page__action chef-page__action--danger"
                    size="mini"
                    disabled={actingId !== null}
                    onClick={() => void processBinding(b.id, () => rejectBinding(b.id, '暂不接收'))}
                  >
                    拒绝
                  </Button>
                  <Button
                    className="chef-page__action chef-page__action--ghost"
                    size="mini"
                    disabled={actingId !== null}
                    onClick={() => void unbind(b)}
                  >
                    取消申请
                  </Button>
                </>
              )}
              {b.status === 'BOUND' && b.ownerSelf && (
                <Text className="chef-dish__desc">本厨默认食客 · 不可单独解除</Text>
              )}
              {b.status === 'BOUND' && !b.ownerSelf && b.removable !== false && (
                <Button
                  className="chef-page__action chef-page__action--danger"
                  size="mini"
                  disabled={actingId !== null}
                  onClick={() => void unbind(b)}
                >
                  解除绑定
                </Button>
              )}
            </View>
          </View>
        ))
      )}
    </View>
  )
}
