import Taro from '@tarojs/taro'
import {create} from 'zustand'
import type {OrderDraftAiResult, OrderDraftAiUnmatched, OrderInsightAiResult} from '@/api/ai'
import {analyzeOrderInsight} from '@/api/ai'
import * as orderApi from '@/api/order'
import type {Order, OrderItem} from '@/types'

const DRAFT_KEY = 'miyf_order_draft'

interface OrderDraft {
  items: OrderItem[]
  scheduledTime: string
  /** 期望用餐时间 HH:mm（选填，提交为 mealTime） */
  scheduledTimeOfDay: string
  note: string
  guestCount: number
}

/** AI 草稿附带信息（不持久化，仅当前会话展示） */
interface AiDraftMeta {
  dinerText: string
  ambiguityNote?: string
  unmatched: OrderDraftAiUnmatched[]
}

interface OrderState {
  /** 从个人中心切到预约 tab 时使用一次，避免将筛选写入本地缓存。 */
  historyTarget: 'ACTIVE' | 'COMPLETED' | null
  orders: Order[]
  currentOrder: Order | null
  draft: OrderDraft
  aiMeta: AiDraftMeta | null
  aiInsight: OrderInsightAiResult | null
  loading: boolean
  listLoading: boolean
  detailLoading: boolean
  loadError: boolean
  detailError: boolean
  fetchOrders: (status?: string) => Promise<void>
  fetchOrderDetail: (id: string) => Promise<void>
  setDraftItem: (item: OrderItem) => void
  removeDraftItem: (dishId: string) => void
  updateDraft: (patch: Partial<Omit<OrderDraft, 'items'>>) => void
  clearDraft: () => void
  applyAiDraft: (result: OrderDraftAiResult, dinerText: string) => void
  clearAiAssist: () => void
  submitOrder: () => Promise<Order | null>
  cancelOrder: (id: string) => Promise<Order | null>
}

const emptyDraft = (): OrderDraft => ({
  items: [],
  scheduledTime: '',
  scheduledTimeOfDay: '',
  note: '',
  guestCount: 2
})

/** 旧草稿和 AI 结果可能含重复菜品。每道菜只选一次，兼容预约接口的必填数量。 */
function uniqueDishes(items: OrderItem[]): OrderItem[] {
  const seen = new Set<string>()
  return items.filter(item => {
    if (!item?.dishId || seen.has(item.dishId)) return false
    seen.add(item.dishId)
    return true
  }).map(item => ({ ...item, quantity: 1 }))
}

function persistDraft(draft: OrderDraft) {
  try {
    Taro.setStorageSync(DRAFT_KEY, draft)
  } catch {
    // ignore storage failures
  }
}

function readStoredDraft(): OrderDraft {
  try {
    const raw = Taro.getStorageSync(DRAFT_KEY) as Partial<OrderDraft> | ''
    if (!raw || typeof raw !== 'object') return emptyDraft()
    const items = Array.isArray(raw.items)
      ? uniqueDishes(raw.items)
      : []
    return {
      items,
      scheduledTime: typeof raw.scheduledTime === 'string' ? raw.scheduledTime : '',
      scheduledTimeOfDay:
        typeof raw.scheduledTimeOfDay === 'string' ? raw.scheduledTimeOfDay : '',
      note: typeof raw.note === 'string' ? raw.note : '',
      guestCount: typeof raw.guestCount === 'number' && raw.guestCount > 0 ? raw.guestCount : 2
    }
  } catch {
    return emptyDraft()
  }
}

function buildRemark(draft: OrderDraft): string {
  // 餐次已走结构化字段，remark 只保留口味偏好
  return draft.note?.trim() || ''
}

function timeToMealType(timeOfDay?: string): string | undefined {
  if (!timeOfDay || !/^\d{2}:\d{2}$/.test(timeOfDay)) return undefined
  const hour = Number(timeOfDay.slice(0, 2))
  if (hour >= 5 && hour < 10) return 'BREAKFAST'
  if (hour >= 10 && hour < 15) return 'LUNCH'
  if (hour >= 15 && hour < 21) return 'DINNER'
  return 'SNACK'
}

function mealTypeToTime(mealType?: string): string {
  const t = (mealType || '').toUpperCase()
  if (t === 'DINNER') return '18:00'
  if (t === 'LUNCH') return '12:00'
  if (t === 'BREAKFAST') return '08:00'
  return ''
}

function setDraft(set: (partial: Partial<OrderState>) => void, draft: OrderDraft) {
  persistDraft(draft)
  set({ draft, aiInsight: null })
}

// 页面显示和下拉刷新可能重叠，列表和详情各自只接收最后一次请求的结果。
let listRequest = 0
let detailRequest = 0
let detailOrderId: string | undefined
let listStatus: string | undefined

export const useOrderStore = create<OrderState>((set, getState) => ({
  historyTarget: null,
  orders: [],
  currentOrder: null,
  draft: readStoredDraft(),
  aiMeta: null,
  aiInsight: null,
  loading: false,
  listLoading: false,
  detailLoading: false,
  loadError: false,
  detailError: false,

  fetchOrders: async (status) => {
    const request = ++listRequest
    listStatus = status
    set({ listLoading: true })
    try {
      const page = await orderApi.fetchMyOrders({
        status: status || undefined,
        page: 1,
        rows: 100
      })
      if (request !== listRequest) return
      set({ orders: page.records || [], listLoading: false, loadError: false })
    } catch {
      if (request === listRequest) set({ listLoading: false, loadError: true })
    }
  },

  fetchOrderDetail: async (id) => {
    const request = ++detailRequest
    detailOrderId = id
    set({ detailLoading: true, detailError: false })
    try {
      const order = await orderApi.fetchOrderDetail(id)
      if (request !== detailRequest) return
      set({ currentOrder: order, detailLoading: false, detailError: false })
    } catch {
      if (request !== detailRequest) return
      const current = getState().currentOrder
      set({ currentOrder: current?.id === id ? current : null, detailLoading: false, detailError: true })
    }
  },

  setDraftItem: (item) => {
    const { draft } = getState()
    const nextItem = { ...item, quantity: 1 }
    const existing = draft.items.find((i) => i.dishId === nextItem.dishId)
    const items = existing
      ? draft.items.map((i) => (i.dishId === nextItem.dishId ? { ...i, ...nextItem } : i))
      : [...draft.items, nextItem]
    setDraft(set, { ...draft, items })
  },

  removeDraftItem: (dishId) => {
    const { draft } = getState()
    const items = draft.items.filter((i) => i.dishId !== dishId)
    setDraft(set, { ...draft, items })
  },

  updateDraft: (patch) => {
    setDraft(set, { ...getState().draft, ...patch })
  },

  clearDraft: () => {
    setDraft(set, emptyDraft())
    set({ aiMeta: null, aiInsight: null })
  },

  applyAiDraft: (result, dinerText) => {
    if (!result.items?.length) return
    const items: OrderItem[] = (result.items || []).map((i) => ({
      dishId: i.dishId,
      dishName: i.dishName,
      quantity: 1,
      note: i.itemNote,
      remark: i.itemNote
    }))
    const timeOfDay = mealTypeToTime(result.mealType)
    const next: OrderDraft = {
      items: uniqueDishes(items),
      scheduledTime: result.mealDate || '',
      scheduledTimeOfDay: timeOfDay,
      note: result.note || '',
      guestCount:
        typeof result.guestCount === 'number' && result.guestCount > 0
          ? result.guestCount
          : 2
    }
    if (!next.items.length) return
    persistDraft(next)
    set({
      draft: next,
      aiMeta: {
        dinerText,
        ambiguityNote: result.ambiguityNote,
        unmatched: result.unmatched || []
      },
      aiInsight: null
    })
    // 分析只适用于生成时的草稿，编辑、清空或重新生成后丢弃迟到的结果。
    void analyzeOrderInsight({ dinerText, draftJson: JSON.stringify(result) })
      .then((insight) => {
        const { draft, aiMeta } = getState()
        if (draft === next && aiMeta && !insight.degraded) set({ aiInsight: insight })
      })
      .catch(() => undefined)
  },

  clearAiAssist: () => {
    set({ aiMeta: null, aiInsight: null })
  },

  submitOrder: async () => {
    const { draft, loading } = getState()
    if (loading || !draft.items.length) {
      return null
    }
    set({ loading: true })
    try {
      const order = await orderApi.createOrder({
        remark: buildRemark(draft) || undefined,
        mealDate: draft.scheduledTime || undefined,
        mealType: timeToMealType(draft.scheduledTimeOfDay),
        mealTime: draft.scheduledTimeOfDay || undefined,
        guestCount: draft.guestCount > 0 ? draft.guestCount : undefined,
        items: draft.items.map((i) => ({
          dishId: i.dishId,
          quantity: i.quantity,
          remark: i.note || i.remark
        }))
      })
      // 下单期间可能已开始编辑下一份草稿，仅清除本次提交的草稿。
      if (getState().draft === draft) getState().clearDraft()
      await getState().fetchOrders()
      return order
    } catch {
      return null
    } finally {
      set({ loading: false })
    }
  },

  cancelOrder: async (id) => {
    if (getState().loading) return null
    set({ loading: true })
    try {
      const order = await orderApi.cancelOrder(id)
      // 取消前发出的查询可能仍返回旧状态，切换到其他预约后保留新详情请求。
      const refreshList = getState().listLoading
      const sameDetail = detailOrderId === id
      if (sameDetail) ++detailRequest
      set({
        loading: false,
        ...(sameDetail ? { currentOrder: order, detailLoading: false, detailError: false } : {}),
        orders: getState().orders.map((o) => (o.id === order.id ? order : o))
      })
      if (refreshList) void getState().fetchOrders(listStatus)
      return order
    } catch {
      set({ loading: false })
      return null
    }
  }
}))
