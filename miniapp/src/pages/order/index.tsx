import { Button, Input, Picker, ScrollView, Text, View } from '@tarojs/components'
import Taro, { useDidShow, usePullDownRefresh } from '@tarojs/taro'
import { useMemo, useRef, useState } from 'react'
import { draftOrderFromText } from '@/api/ai'
import { openHomeMenu } from '@/utils/homeMenu'
import { fetchMyBinding } from '@/api/kitchen'
import ChefOrders from '@/pages/chef/ChefOrders'
import AiPromptSheet from '@/components/AiPromptSheet'
import DraftOrderLine from '@/components/DraftOrderLine'
import OrderCard from '@/components/OrderCard'
import EmptyState from '@/components/EmptyState'
import Loading from '@/components/Loading'
import MiniIcon from '@/components/MiniIcon'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import { useOrderStore } from '@/stores/orderStore'
import { PRODUCT_META, useProductStore } from '@/stores/productStore'
import { useUserStore } from '@/stores/userStore'
import type { OrderStatus } from '@/types'
import {
  isDinerSubscribeReady,
  prefetchDinerWxSubscribeConfig,
  requestDinerOrderStatusSubscribe
} from '@/utils/wxSubscribe'
import './index.scss'

type TabKey = 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'ALL'

const ACTIVE_STATUSES: OrderStatus[] = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY']
const GUEST_COUNTS = Array.from({ length: 50 }, (_, index) => index + 1)
const GUEST_LABELS = GUEST_COUNTS.map((count) => `${count} 位`)

const TABS: { key: TabKey; label: string }[] = [
  { key: 'ACTIVE', label: '进行中' },
  { key: 'COMPLETED', label: '已完成' },
  { key: 'CANCELLED', label: '已取消' },
  { key: 'ALL', label: '全部' }
]

function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 只推荐尚未开始的餐次，按本地日历跨月、跨年。 */
function upcomingMeals(now: Date) {
  const meals: { date: string; time: string; label: string }[] = []
  for (const [offset, day] of ['今天', '明天', '后天'].entries()) {
    const date = new Date(now)
    date.setDate(date.getDate() + offset)
    for (const hour of [12, 18]) {
      date.setHours(hour, 0, 0, 0)
      if (date <= now) continue
      meals.push({
        date: localDate(date),
        time: `${hour}:00`,
        label: `${day} · ${hour === 12 ? '午餐' : '晚餐'}`
      })
      if (meals.length === 3) return meals
    }
  }
  return meals
}

function formatShortDate(iso: string): string {
  if (!iso) return '—'
  const parts = iso.split('-')
  if (parts.length < 3) return iso
  return `${Number(parts[1])}/${Number(parts[2])}`
}

export default function OrderIndexPage() {
  const {
    orders,
    draft,
    aiMeta,
    aiInsight,
    listLoading: loading,
    loadError,
    fetchOrders,
    updateDraft,
    removeDraftItem,
    setDraftItem,
    submitOrder,
    clearDraft,
    applyAiDraft
  } = useOrderStore()
  const { isLoggedIn, requireLogin, user, refreshProfile } = useUserStore()
  const setProduct = useProductStore((s) => s.setProduct)
  const [tab, setTab] = useState<TabKey>('ACTIVE')
  const [needJoin, setNeedJoin] = useState(false)
  const [pending, setPending] = useState(false)
  const [kitchenName, setKitchenName] = useState('')
  const [gateLoading, setGateLoading] = useState(true)
  const [chefReady, setChefReady] = useState(false)
  const showChef = chefReady && isLoggedIn && user?.chef && user.activeRole === 'CHEF'
  const [gateError, setGateError] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiText, setAiText] = useState('')
  const [aiSubmitting, setAiSubmitting] = useState(false)
  const [subscribeReady, setSubscribeReady] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submitLock = useRef(false)
  const now = new Date()
  const minDate = localDate(now)
  const meals = upcomingMeals(now)
  const selectedMeal = meals.find((meal) => meal.date === draft.scheduledTime && meal.time === draft.scheduledTimeOfDay)

  const reload = () => fetchOrders()

  const filteredOrders = useMemo(() => {
    if (tab === 'ALL') return orders
    if (tab === 'ACTIVE') return orders.filter((o) => ACTIVE_STATUSES.includes(o.status))
    return orders.filter((o) => o.status === tab)
  }, [orders, tab])

  const bootstrapGate = async () => {
    setGateLoading(true)
    setGateError(false)
    try {
      const profile = (await refreshProfile()) || user
      const chef = Boolean(profile?.chef && profile.activeRole === 'CHEF')
      setChefReady(chef)
      if (chef) return
      const binding = await fetchMyBinding()
      if (!binding || binding.status !== 'BOUND') {
        setNeedJoin(true)
        setPending(binding?.status === 'PENDING')
        setKitchenName(binding?.kitchenName || '')
        clearDraft()
      } else {
        setNeedJoin(false)
        setPending(false)
        setKitchenName(binding.kitchenName || '')
        await reload()
        void prefetchDinerWxSubscribeConfig().then(() => {
          setSubscribeReady(isDinerSubscribeReady())
        })
      }
    } catch {
      setGateError(true)
    } finally {
      setGateLoading(false)
    }
  }

  useDidShow(() => {
    setProduct('kitchen')
    Taro.setNavigationBarTitle({ title: PRODUCT_META.kitchen.brand })
    if (!isLoggedIn) {
      void requireLogin()
      return
    }
    const target = useOrderStore.getState().historyTarget
    if (target) {
      useOrderStore.setState({ historyTarget: null })
      setTab(target)
    }
    void bootstrapGate().then(() => {
      if (target) Taro.nextTick(() => Taro.pageScrollTo({ selector: '#reservations', duration: 200 }))
    })
  })

  usePullDownRefresh(async () => {
    if (showChef) return
    try {
      if (isLoggedIn) await bootstrapGate()
    } finally {
      Taro.stopPullDownRefresh()
    }
  })

  const confirmClear = async () => {
    const result = await Taro.showModal({
      title: '清空预约单？',
      content: '已选菜品、用餐安排和备注都会清除。',
      confirmText: '清空',
      confirmColor: '#b83e27'
    })
    if (result.confirm) clearDraft()
  }

  const handleSubmit = async () => {
    if (submitLock.current) return
    if (needJoin) {
      Taro.showToast({ title: '请先加入厨房', icon: 'none' })
      return
    }
    if (!draft.items.length) {
      Taro.showToast({ title: '先选一道想吃的菜吧', icon: 'none' })
      return
    }
    if (!GUEST_COUNTS.includes(draft.guestCount)) {
      Taro.showToast({ title: '请选择 1 至 50 位用餐人数', icon: 'none' })
      return
    }
    const current = new Date()
    const today = localDate(current)
    if (draft.scheduledTime && draft.scheduledTime < today) {
      Taro.showToast({ title: '期望日期不能早于今天', icon: 'none' })
      return
    }
    if (
      draft.scheduledTime === today &&
      draft.scheduledTimeOfDay &&
      draft.scheduledTimeOfDay <= current.toTimeString().slice(0, 5)
    ) {
      Taro.showToast({ title: '用餐时间已过，请重新选择', icon: 'none' })
      return
    }
    if (!isLoggedIn) {
      void requireLogin()
      return
    }
    submitLock.current = true
    setSubmitting(true)
    try {
      // 订阅授权须在用户手势链路内；失败不挡提交
      await requestDinerOrderStatusSubscribe()
      if (useOrderStore.getState().draft !== draft) {
        Taro.showToast({ title: '预约单已更新，请确认后重新提交', icon: 'none' })
        return
      }
      const order = await submitOrder()
      if (order) {
        setTab('ACTIVE')
        Taro.showToast({ title: order.displayTip || '厨房收到啦', icon: 'success' })
      }
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  const handlePickDate = (e: { detail: { value: string } }) => {
    updateDraft({ scheduledTime: String(e.detail.value) })
  }

  const handlePickTimeOfDay = (e: { detail: { value: string } }) => {
    updateDraft({ scheduledTimeOfDay: String(e.detail.value) })
  }

  const handlePickGuest = (e: { detail: { value: string | number } }) => {
    updateDraft({ guestCount: GUEST_COUNTS[Number(e.detail.value)] || 2 })
  }

  const runAiOrderDraft = async () => {
    const text = aiText.trim()
    if (!text) {
      Taro.showToast({ title: '请先说一句想吃的', icon: 'none' })
      return
    }
    if (aiSubmitting) return
    setAiSubmitting(true)
    try {
      const result = await draftOrderFromText(text)
      applyAiDraft(result, text)
      setAiOpen(false)
      setAiText('')
      if (result.degraded && result.items.length === 0) {
        Taro.showToast({ title: 'AI 暂不可用，请手动选菜', icon: 'none' })
        return
      }
      if (result.items.length === 0) {
        Taro.showToast({
          title: (result.ambiguityNote || '没匹配到在售菜品').slice(0, 40),
          icon: 'none'
        })
        return
      }
      Taro.showToast({ title: `已生成草稿 ${result.items.length} 样`, icon: 'none' })
    } catch {
      // request toast
    } finally {
      setAiSubmitting(false)
    }
  }

  const applyReplaceSuggestion = (replaceDishId?: string, replaceDishName?: string) => {
    if (!replaceDishId || !replaceDishName) return
    setDraftItem({
      dishId: replaceDishId,
      dishName: replaceDishName,
      quantity: 1
    })
    Taro.showToast({ title: `已加入「${replaceDishName}」`, icon: 'none' })
  }

  const verdictClass = (verdict?: string) => {
    const v = (verdict || '').toUpperCase()
    if (v === 'CAUTION') return 'caution'
    if (v === 'AVOID') return 'avoid'
    return 'ok'
  }

  const verdictLabel = (verdict?: string) => {
    const v = (verdict || '').toUpperCase()
    if (v === 'CAUTION') return '留意'
    if (v === 'AVOID') return '慎选'
    return '合适'
  }

  if (!isLoggedIn) {
    return <Loading fullscreen text="正在前往登录…" />
  }

  if (showChef) return <ChefOrders />

  if (gateLoading || (loading && !orders.length && !draft.items.length && !loadError && !needJoin)) {
    return <Loading fullscreen text="整理预约单…" />
  }

  if (gateError) {
    return <EmptyState title="暂时无法读取厨房信息" actionText="重试" onAction={() => void bootstrapGate()} />
  }

  if (needJoin) {
    return (
      <View className="order-page">
        <EmptyState
          icon="ticket"
          title={pending ? '等待厨师确认' : '先加入厨房'}
          description="没有公开菜单。绑定一位厨师后才能预约。"
          actionText="去加入厨房"
          onAction={() => Taro.navigateTo({ url: '/pages/join/index' })}
        />
      </View>
    )
  }

  return (
    <View className="order-page">
      <View className="order-page__top">
        <ServiceSwitcher compact />
        <Text
          className="order-page__jump"
          onClick={() => Taro.pageScrollTo({ selector: '#reservations', duration: 240 })}
        >
          预约记录 ↓
        </Text>
      </View>

      {draft.items.length === 0 && (
        <View className="order-page__hero">
          <Text className="order-page__hero-kicker">{kitchenName || '我的厨房'}</Text>
          <Text className="order-page__hero-title">安排下一餐</Text>
          <Text className="order-page__hero-sub">选几道喜欢的菜，再告诉厨师什么时候开饭。</Text>
          <Button className="order-page__cta-btn" onClick={openHomeMenu}>
            去选菜
          </Button>
        </View>
      )}

      {draft.items.length > 0 && (
        <View className={submitting ? 'order-page__busy' : ''}>
          <View className="order-page__hero">
            <Text className="order-page__hero-kicker">{kitchenName || '我的厨房'}</Text>
            <Text className="order-page__hero-title">什么时候开饭？</Text>
            <View className="order-page__meal-pick">
              {meals.map((p) => (
                <View
                  key={p.label}
                  className={`order-page__meal-chip ck-pressable ${selectedMeal === p ? 'order-page__meal-chip--on' : ''}`}
                  onClick={() =>
                    updateDraft(
                      selectedMeal === p
                        ? { scheduledTime: '', scheduledTimeOfDay: '' }
                        : { scheduledTime: p.date, scheduledTimeOfDay: p.time }
                    )
                  }
                >
                  <Text>{p.label}</Text>
                </View>
              ))}
            </View>
            <View className="order-page__custom-row">
              <Picker mode="date" start={minDate} value={draft.scheduledTime || minDate} onChange={handlePickDate}>
                <View className="order-page__picker">
                  <MiniIcon name="calendar" size="sm" tone="pine" />
                  {draft.scheduledTime ? formatShortDate(draft.scheduledTime) : '选日期'}
                </View>
              </Picker>
              <Picker mode="time" value={draft.scheduledTimeOfDay || '12:00'} onChange={handlePickTimeOfDay}>
                <View className="order-page__picker">
                  <MiniIcon name="watch" size="sm" tone="pine" />
                  {draft.scheduledTimeOfDay || '选时间'}
                </View>
              </Picker>
              <Picker
                mode="selector"
                range={GUEST_LABELS}
                value={Math.max(0, GUEST_COUNTS.indexOf(draft.guestCount))}
                onChange={handlePickGuest}
              >
                <View className="order-page__picker">
                  <MiniIcon name="people" size="sm" tone="pine" />
                  {draft.guestCount} 位
                </View>
              </Picker>
            </View>
          </View>

          <View className="order-page__draft">
            <View className="order-page__draft-head">
              <Text className="order-page__draft-title">已选 {draft.items.length} 道菜</Text>
              <View className="order-page__more ck-pressable" onClick={openHomeMenu}>
                <MiniIcon name="plus" tone="pine" size="sm" />
                <Text>继续选菜</Text>
              </View>
              <Text className="order-page__draft-clear" onClick={confirmClear}>
                清空
              </Text>
            </View>

            {aiMeta?.ambiguityNote ? <Text className="order-page__ai-note">{aiMeta.ambiguityNote}</Text> : null}
            {aiMeta?.unmatched?.length ? (
              <View className="order-page__unmatched">
                {aiMeta.unmatched.map((u, i) => (
                  <Text key={`${u.rawText}-${i}`} className="order-page__unmatched-item">
                    未匹配「{u.rawText}」：{u.reason}
                  </Text>
                ))}
              </View>
            ) : null}

            <View className="order-page__draft-lines">
              {draft.items.map((item) => (
                <DraftOrderLine
                  key={item.dishId}
                  dishId={item.dishId}
                  dishName={item.dishName}
                  coverUrl={item.coverUrl}
                  onRemove={() => removeDraftItem(item.dishId)}
                />
              ))}
            </View>

            <View className="order-page__submit-row">
              <Input
                className="order-page__note-input"
                placeholder="备注：口味偏好、忌口等"
                value={draft.note}
                onInput={(e) => updateDraft({ note: e.detail.value })}
              />
              <Button
                className="order-page__submit-btn"
                loading={submitting}
                disabled={submitting}
                onClick={handleSubmit}
              >
                {submitting ? '提交中' : '提交预约'}
              </Button>
            </View>
            {subscribeReady ? (
              <Text className="order-page__subscribe-hint">提交时将请求订阅：预约有新动态时通知我（可跳过）</Text>
            ) : null}
          </View>
        </View>
      )}

      <View className="order-page__ai-entry ck-pressable" onClick={() => setAiOpen(true)}>
        <MiniIcon name="spark" size="sm" tone="pine" />
        <Text className="order-page__ai-entry-txt">说句话点菜</Text>
        <Text className="order-page__ai-entry-go">试一试 ›</Text>
      </View>

      {aiInsight && !aiInsight.degraded ? (
        <View className={`order-page__insight order-page__insight--${verdictClass(aiInsight.overallVerdict)}`}>
          <View className="order-page__insight-head">
            <Text className="order-page__insight-badge">{verdictLabel(aiInsight.overallVerdict)}</Text>
            <Text className="order-page__insight-title">饮食参考</Text>
          </View>
          {aiInsight.summary ? <Text className="order-page__insight-summary">{aiInsight.summary}</Text> : null}
          {(aiInsight.dishInsights || []).map((d) => (
            <View key={d.dishId} className="order-page__insight-dish">
              <Text className={`order-page__insight-v order-page__insight-v--${verdictClass(d.verdict)}`}>
                {verdictLabel(d.verdict)}
              </Text>
              <View className="order-page__insight-dish-body">
                <Text className="order-page__insight-dish-name">{d.dishName}</Text>
                {d.reason ? <Text className="order-page__insight-dish-reason">{d.reason}</Text> : null}
              </View>
            </View>
          ))}
          {(aiInsight.suggestions || []).map((s, i) => (
            <View key={`${s.type}-${i}`} className="order-page__insight-sug">
              <Text className="order-page__insight-sug-txt">{s.text}</Text>
              {s.type === 'REPLACE' && s.replaceDishId ? (
                <Text
                  className="order-page__insight-sug-act"
                  onClick={() => applyReplaceSuggestion(s.replaceDishId, s.replaceDishName)}
                >
                  换成它
                </Text>
              ) : null}
            </View>
          ))}
          {aiInsight.disclaimer ? <Text className="order-page__insight-disc">{aiInsight.disclaimer}</Text> : null}
        </View>
      ) : null}

      <View id="reservations" className="order-page__sec-row">
        <Text className="order-page__section-title">我的预约</Text>
      </View>

      <ScrollView scrollX className="order-page__tabs" enhanced showScrollbar={false}>
        {TABS.map((t) => (
          <View
            key={t.key}
            className={`order-page__tab ck-pressable ${tab === t.key ? 'order-page__tab--active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            <Text>{t.label}</Text>
          </View>
        ))}
      </ScrollView>

      <View className="order-page__history">
        {loadError ? (
          <EmptyState
            icon="order"
            title="加载失败"
            description="预约记录暂时拉不下来，请重试"
            actionText="重试"
            onAction={() => void reload()}
          />
        ) : filteredOrders.length === 0 ? (
          <EmptyState
            icon="order"
            title={tab === 'ALL' ? '还没有预约记录' : `暂无${TABS.find((t) => t.key === tab)?.label}的预约`}
            description={tab === 'ACTIVE' ? '提交后可在这里查看备餐进度' : undefined}
          />
        ) : (
          filteredOrders.map((order) => <OrderCard key={order.id} order={order} />)
        )}
      </View>

      <AiPromptSheet
        visible={aiOpen}
        title="说句话点菜"
        hint="只匹配当前厨房在售菜品，生成预约草稿，不会自动提交。"
        placeholder="例如：明天中午两个人，想吃清淡点，来个鱼和素菜，少辣"
        submitting={aiSubmitting}
        text={aiText}
        onTextChange={setAiText}
        onClose={() => setAiOpen(false)}
        onSubmit={() => void runAiOrderDraft()}
      />
    </View>
  )
}
