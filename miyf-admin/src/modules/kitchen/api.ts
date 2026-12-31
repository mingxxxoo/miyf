import { del, get, post, put } from '@/api/http'
import { asPage, sid, toPageParams } from '@/api/page'
import { toResourceUrl } from '@/api/resourceUrl'
import type {
  Category,
  Comment,
  DashboardStats,
  Dish,
  DishRecipe,
  Order,
  OrderItem,
  OrderStatus,
  PageQuery,
  PageResult,
  RecipeIngredient,
  RecipeStep,
  User
} from '@/types'

function mapCategory(raw: Record<string, unknown>): Category {
  const status = String(raw.status ?? 'ENABLED').toUpperCase()
  return {
    kitchenId: raw.kitchenId ? sid(raw.kitchenId) : undefined,
    id: sid(raw.id),
    name: String(raw.name ?? ''),
    icon: raw.icon ? String(raw.icon) : undefined,
    sortOrder: Number(raw.sortOrder ?? 0),
    status,
    enabled: status === 'ENABLED',
    lastModifyTime: raw.lastModifyTime ? String(raw.lastModifyTime) : undefined
  }
}

function mapDish(raw: Record<string, unknown>): Dish {
  const ratingCount = Number(raw.ratingCount ?? 0)
  const cover = toResourceUrl(String(raw.coverImage ?? raw.coverUrl ?? '')) ?? ''
  const status = String(raw.status ?? 'DRAFT').toUpperCase()
  return {
    id: sid(raw.id),
    name: String(raw.name ?? ''),
    subtitle: raw.subtitle ? String(raw.subtitle) : undefined,
    description: raw.description ? String(raw.description) : undefined,
    coverImage: cover || undefined,
    coverUrl: cover || undefined,
    categoryId: sid(raw.categoryId),
    categoryName: raw.categoryName ? String(raw.categoryName) : undefined,
    status,
    stockType: (raw.stockType as Dish['stockType']) || 'UNLIMITED',
    stock: raw.stock != null ? Number(raw.stock) : undefined,
    unit: raw.unit ? String(raw.unit) : undefined,
    sortOrder: raw.sortOrder != null ? Number(raw.sortOrder) : undefined,
    recommend: Boolean(raw.recommend ?? raw.recommended),
    recommended: Boolean(raw.recommend ?? raw.recommended),
    rating: ratingCount > 0 && raw.rating != null ? Number(raw.rating) : undefined,
    ratingCount,
    images: Array.isArray(raw.images)
      ? (raw.images as string[]).map((u) => toResourceUrl(u) ?? u).filter(Boolean)
      : undefined,
    kitchenId: raw.kitchenId ? sid(raw.kitchenId) : undefined,
    auditStatus: raw.auditStatus ? String(raw.auditStatus) : undefined,
    rejectReason: raw.rejectReason ? String(raw.rejectReason) : undefined
  }
}

function mapMaterial(list: unknown): RecipeIngredient[] {
  if (!Array.isArray(list)) return []
  return list.map((item) => {
    const o = item as Record<string, unknown>
    return {
      name: String(o.name ?? ''),
      amount: o.amount != null ? String(o.amount) : undefined,
      iconKey: o.iconKey ? String(o.iconKey) : undefined,
      unit: o.unit == null ? undefined : String(o.unit),
      processing: o.processing == null ? undefined : String(o.processing),
      required: typeof o.required === 'boolean' ? o.required : undefined,
      substitute: o.substitute == null ? undefined : String(o.substitute),
      note: o.note == null ? undefined : String(o.note)
    }
  })
}

function mapSteps(list: unknown): RecipeStep[] {
  if (!Array.isArray(list)) return []
  return list.map((item, idx) => {
    const o = item as Record<string, unknown>
    return {
      step: Number(o.step ?? idx + 1),
      title: o.title ? String(o.title) : undefined,
      content: String(o.content ?? o.description ?? ''),
      description: o.description ? String(o.description) : undefined,
      image: o.image ? String(o.image) : undefined,
      video: o.video ? String(o.video) : undefined,
      durationSeconds: o.durationSeconds == null ? undefined : Number(o.durationSeconds),
      timerType: o.timerType ? String(o.timerType) : undefined,
      parallelGroup: o.parallelGroup ? String(o.parallelGroup) : undefined,
      completionHint: o.completionHint ? String(o.completionHint) : undefined,
      warning: o.warning ? String(o.warning) : undefined,
      required: typeof o.required === 'boolean' ? o.required : undefined,
      canUndo: typeof o.canUndo === 'boolean' ? o.canUndo : undefined,
      imageUrl: toResourceUrl(o.imageUrl ? String(o.imageUrl) : o.image ? String(o.image) : undefined)
    }
  })
}

function mapRecipe(raw: Record<string, unknown>): DishRecipe {
  return {
    id: sid(raw.id) || undefined,
    dishId: sid(raw.dishId),
    dishName: raw.dishName ? String(raw.dishName) : undefined,
    description: raw.description ? String(raw.description) : undefined,
    difficulty: raw.difficulty ? String(raw.difficulty) : undefined,
    prepareMinutes: raw.prepareMinutes != null ? Number(raw.prepareMinutes) : undefined,
    cookMinutes: raw.cookMinutes != null ? Number(raw.cookMinutes) : undefined,
    servings: raw.servings != null ? Number(raw.servings) : undefined,
    ingredients: mapMaterial(raw.ingredients),
    seasonings: mapMaterial(raw.seasonings),
    steps: mapSteps(raw.steps),
    tips: raw.tips ? String(raw.tips) : undefined,
    nutrition: raw.nutrition as DishRecipe['nutrition'],
    lastModifyTime: raw.lastModifyTime ? String(raw.lastModifyTime) : undefined
  }
}

function mapOrderItem(raw: Record<string, unknown>): OrderItem {
  const cover = toResourceUrl(
    raw.coverImage != null || raw.coverUrl != null ? String(raw.coverImage ?? raw.coverUrl) : undefined
  )
  return {
    id: raw.id ? sid(raw.id) : undefined,
    dishId: sid(raw.dishId),
    dishName: String(raw.dishName ?? ''),
    quantity: Number(raw.quantity ?? 0),
    unit: raw.unit ? String(raw.unit) : undefined,
    coverUrl: cover,
    note: raw.remark ? String(raw.remark) : raw.note ? String(raw.note) : undefined,
    remark: raw.remark ? String(raw.remark) : undefined
  }
}

function mapOrder(raw: Record<string, unknown>): Order {
  const items = Array.isArray(raw.items) ? (raw.items as Record<string, unknown>[]).map(mapOrderItem) : []
  const remark = raw.remark ? String(raw.remark) : undefined
  return {
    id: sid(raw.id),
    orderNo: String(raw.orderNo ?? ''),
    kitchenName: raw.kitchenName ? String(raw.kitchenName) : undefined,
    kitchenId: raw.kitchenId ? sid(raw.kitchenId) : undefined,
    scheduledTime: [raw.mealDate, raw.mealTime || raw.mealType].filter(Boolean).join(' '),
    userId: sid(raw.userId),
    userNickname: raw.userNickname ? String(raw.userNickname) : undefined,
    status: String(raw.status ?? 'PENDING').toUpperCase() as OrderStatus,
    items,
    note: remark,
    remark,
    createTime: String(raw.createTime ?? ''),
    lastModifyTime: raw.lastModifyTime ? String(raw.lastModifyTime) : undefined,
    displayTip: raw.displayTip ? String(raw.displayTip) : undefined
  }
}

function mapComment(raw: Record<string, unknown>): Comment {
  const status = String(raw.status ?? 'NORMAL').toUpperCase()
  return {
    id: sid(raw.id),
    orderId: sid(raw.orderId),
    dishId: sid(raw.dishId),
    dishName: raw.dishName ? String(raw.dishName) : undefined,
    userId: sid(raw.userId),
    userNickname: raw.userNickname ? String(raw.userNickname) : undefined,
    userAvatar: raw.userAvatar ? String(raw.userAvatar) : undefined,
    rating: Number(raw.rating ?? 0),
    content: raw.content ? String(raw.content) : undefined,
    images: Array.isArray(raw.images)
      ? (raw.images as string[]).map((u) => toResourceUrl(u) ?? u).filter(Boolean)
      : undefined,
    status,
    hidden: status === 'HIDDEN',
    createTime: String(raw.createTime ?? '')
  }
}

export const dashboardApi = {
  stats: async (days = 7): Promise<DashboardStats> => {
    const raw = await get<Partial<DashboardStats> | null>('/admin/dashboard/stats', { days })
    return {
      totalUsers: Number(raw?.totalUsers ?? 0),
      totalDishes: Number(raw?.totalDishes ?? 0),
      pendingReviews: Number(raw?.pendingReviews ?? 0),
      previousTrend: raw?.previousTrend ?? [],
      userCount: Number(raw?.userCount ?? 0),
      todayOrders: Number(raw?.todayOrders ?? 0),
      dishCount: Number(raw?.dishCount ?? 0),
      pendingComments: Number(raw?.pendingComments ?? 0),
      reservationTrend: Array.isArray(raw?.reservationTrend) ? raw.reservationTrend : [],
      hotDishes: (raw?.hotDishes ?? []).map((d) => ({ ...d, coverImage: toResourceUrl(d.coverImage) || undefined })),
      ratingDistribution: Array.isArray(raw?.ratingDistribution) ? raw.ratingDistribution : [],
      userActivity: Array.isArray(raw?.userActivity) ? raw.userActivity : []
    }
  }
}

export const userApi = {
  page: (params: PageQuery & { status?: string }) =>
    get<PageResult<User>>('/admin/users', toPageParams(params)).then((r) => asPage(r, params.page, params.pageSize)),
  detail: (id: string) => get<User>(`/admin/users/${id}`),
  updateStatus: (id: string, status: 'ENABLED' | 'DISABLED') => put<User>(`/admin/users/${id}/status`, { status })
}

export const categoryApi = {
  list: async (): Promise<Category[]> => {
    const list = await get<Record<string, unknown>[]>('/admin/categories')
    return (list || []).map(mapCategory)
  },
  page: async (params?: PageQuery): Promise<PageResult<Category>> => {
    const list = await categoryApi.list()
    const keyword = params?.keyword?.trim().toLowerCase()
    const filtered = keyword ? list.filter((c) => c.name.toLowerCase().includes(keyword)) : list
    const page = params?.page ?? 1
    const pageSize = params?.pageSize ?? 10
    const start = (page - 1) * pageSize
    return {
      records: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize
    }
  },
  create: async (data: Partial<Category>) => {
    const raw = await post<Record<string, unknown>>('/admin/categories', {
      name: data.name,
      icon: data.icon,
      sortOrder: data.sortOrder ?? 0,
      status: data.status ?? (data.enabled === false ? 'DISABLED' : 'ENABLED')
    })
    return mapCategory(raw)
  },
  update: async (id: string, data: Partial<Category>) => {
    const raw = await put<Record<string, unknown>>(`/admin/categories/${id}`, {
      name: data.name,
      icon: data.icon,
      sortOrder: data.sortOrder ?? 0,
      status: data.status ?? (data.enabled === false ? 'DISABLED' : 'ENABLED')
    })
    return mapCategory(raw)
  },
  remove: (id: string) => del<void>(`/admin/categories/${id}`)
}

function toDishSaveBody(data: Partial<Dish>) {
  const images = Array.isArray(data.images)
    ? data.images.map((img) => (typeof img === 'string' ? img : img.url)).filter((url): url is string => Boolean(url))
    : undefined
  const cover =
    data.coverImage !== undefined ? data.coverImage : data.coverUrl !== undefined ? data.coverUrl : undefined
  return {
    kitchenId: data.kitchenId,
    categoryId: data.categoryId,
    name: data.name,
    subtitle: data.subtitle,
    description: data.description,
    // undefined = 不改封面；空串 = 清空（服务端 blankToNull）
    ...(cover !== undefined ? { coverImage: cover || '' } : {}),
    sortOrder: data.sortOrder,
    recommend: data.recommend ?? data.recommended,
    stockType: data.stockType,
    stock: data.stock,
    unit: data.unit,
    images
  }
}

export const dishApi = {
  page: async (
    params: PageQuery & {
      categoryId?: string
      status?: string
      auditStatus?: string
      kitchenId?: string
    }
  ) => {
    const raw = await get<PageResult<Record<string, unknown>>>('/admin/dishes', toPageParams(params))
    const page = asPage(raw, params.page, params.pageSize)
    return { ...page, records: page.records.map(mapDish) }
  },
  detail: async (id: string) => mapDish(await get<Record<string, unknown>>(`/admin/dishes/${id}`)),
  create: async (data: Partial<Dish>) => {
    const raw = await post<Record<string, unknown>>('/admin/dishes', toDishSaveBody(data))
    return mapDish(raw)
  },
  update: async (id: string, data: Partial<Dish>) => {
    const raw = await put<Record<string, unknown>>(`/admin/dishes/${id}`, toDishSaveBody(data))
    return mapDish(raw)
  },
  remove: (id: string) => del<void>(`/admin/dishes/${id}`),
  submitAudit: async (id: string) => mapDish(await post<Record<string, unknown>>(`/admin/dishes/${id}/submit-audit`)),
  withdrawAudit: async (id: string) =>
    mapDish(await post<Record<string, unknown>>(`/admin/dishes/${id}/withdraw-audit`)),
  publish: async (id: string) => mapDish(await post<Record<string, unknown>>(`/admin/dishes/${id}/publish`)),
  unpublish: async (id: string) => mapDish(await post<Record<string, unknown>>(`/admin/dishes/${id}/unpublish`))
}

function toRecipeSaveBody(data: Partial<DishRecipe>) {
  return {
    dishId: data.dishId,
    description: data.description,
    difficulty: data.difficulty,
    prepareMinutes: data.prepareMinutes,
    cookMinutes: data.cookMinutes,
    servings: data.servings,
    ingredients: data.ingredients,
    seasonings: data.seasonings,
    steps: (data.steps || []).map((s, i) => ({
      step: s.step ?? i + 1,
      title: s.title,
      description: s.description || s.content || '',
      image: s.image || s.imageUrl,
      video: s.video,
      durationSeconds: s.durationSeconds,
      timerType: s.timerType,
      parallelGroup: s.parallelGroup,
      completionHint: s.completionHint,
      warning: s.warning,
      required: s.required,
      canUndo: s.canUndo
    })),
    tips: data.tips,
    nutrition: typeof data.nutrition === 'string' ? undefined : data.nutrition
  }
}

export const recipeApi = {
  list: async (dishId?: string): Promise<DishRecipe[]> => {
    const raw = await get<Record<string, unknown>[]>('/admin/recipes', dishId ? { dishId } : undefined)
    return (raw || []).map(mapRecipe)
  },
  page: async (params?: PageQuery): Promise<PageResult<DishRecipe>> => {
    const raw = await get<PageResult<Record<string, unknown>> | Record<string, unknown>[]>(
      '/admin/recipes',
      toPageParams(params)
    )
    if (Array.isArray(raw)) {
      const page = params?.page ?? 1
      const pageSize = params?.pageSize ?? 10
      const start = (page - 1) * pageSize
      const mapped = raw.map(mapRecipe)
      return {
        records: mapped.slice(start, start + pageSize),
        total: mapped.length,
        page,
        pageSize
      }
    }
    const page = asPage(raw, params?.page, params?.pageSize)
    return { ...page, records: page.records.map(mapRecipe) }
  },
  detail: async (id: string) => mapRecipe(await get<Record<string, unknown>>(`/admin/recipes/${id}`)),
  create: async (data: Partial<DishRecipe>) => {
    const raw = await post<Record<string, unknown>>('/admin/recipes', toRecipeSaveBody(data))
    return mapRecipe(raw)
  },
  update: async (id: string, data: Partial<DishRecipe>) => {
    const raw = await put<Record<string, unknown>>(`/admin/recipes/${id}`, toRecipeSaveBody(data))
    return mapRecipe(raw)
  },
  remove: (id: string) => del<void>(`/admin/recipes/${id}`)
}

export const orderApi = {
  page: async (params: PageQuery & { status?: string; keyword?: string; kitchenId?: string }) => {
    const raw = await get<PageResult<Record<string, unknown>>>('/admin/orders', toPageParams(params))
    const page = asPage(raw, params.page, params.pageSize)
    return { ...page, records: page.records.map(mapOrder) }
  },
  detail: async (id: string) => mapOrder(await get<Record<string, unknown>>(`/admin/orders/${id}`)),
  updateStatus: async (id: string, status: OrderStatus) =>
    mapOrder(await put<Record<string, unknown>>(`/admin/orders/${id}/status`, { status }))
}

export const commentApi = {
  approve: (id: string) => post(`/admin/comments/${id}/approve`),
  page: async (params: PageQuery & { hidden?: boolean; status?: string }) => {
    let status = params.status
    if (params.hidden === true) status = 'HIDDEN'
    if (params.hidden === false) status = 'NORMAL'
    const raw = await get<PageResult<Record<string, unknown>>>('/admin/comments', toPageParams({ ...params, status }))
    const page = asPage(raw, params.page, params.pageSize)
    return { ...page, records: page.records.map(mapComment) }
  },
  hide: async (id: string) => mapComment(await post<Record<string, unknown>>(`/admin/comments/${id}/hide`)),
  restore: async (id: string) => mapComment(await post<Record<string, unknown>>(`/admin/comments/${id}/restore`)),
  remove: (id: string) => del<void>(`/admin/comments/${id}`),
  rebuildRating: (dishId: string) => post(`/admin/comments/rebuild-rating/${dishId}`)
}

export const kitchenApi = {
  page: (params: PageQuery & { status?: string }) =>
    get<PageResult<Record<string, unknown>>>('/admin/kitchens', toPageParams(params)).then((r) => {
      const page = asPage(r, params.page, params.pageSize)
      return {
        ...page,
        records: page.records.map((raw) => ({
          id: sid(raw.id),
          ownerUserId: sid(raw.ownerUserId),
          coverImage: raw.coverImage ? (toResourceUrl(String(raw.coverImage)) ?? undefined) : undefined,
          createTime: raw.createTime ? String(raw.createTime) : undefined,
          name: String(raw.name ?? ''),
          intro: raw.intro ? String(raw.intro) : undefined,
          status: String(raw.status ?? 'OPEN')
        }))
      }
    }),
  updateStatus: (id: string, status: string) =>
    put<Record<string, unknown>>(`/admin/kitchens/${id}/status?status=${encodeURIComponent(status)}`)
}

export const bindingApi = {
  page: (params: PageQuery & { status?: string; kitchenId?: string }) =>
    get<PageResult<Record<string, unknown>>>('/admin/bindings', toPageParams(params)).then((r) => {
      const page = asPage(r, params.page, params.pageSize)
      return {
        ...page,
        records: page.records.map((raw) => ({
          id: sid(raw.id),
          kitchenId: sid(raw.kitchenId),
          kitchenName: raw.kitchenName ? String(raw.kitchenName) : '',
          dinerUserId: sid(raw.dinerUserId),
          dinerNickname: raw.dinerNickname ? String(raw.dinerNickname) : '',
          appliedAt: raw.appliedAt ? String(raw.appliedAt) : undefined,
          decidedAt: raw.decidedAt ? String(raw.decidedAt) : undefined,
          unboundAt: raw.unboundAt ? String(raw.unboundAt) : undefined,
          removable: raw.removable !== false && raw.ownerSelf !== true,
          status: String(raw.status ?? ''),
          rejectReason: raw.rejectReason ? String(raw.rejectReason) : undefined
        }))
      }
    }),
  unbind: (id: string) => post(`/admin/bindings/${id}/unbind`)
}

export const dishAuditApi = {
  list: () =>
    get<Record<string, unknown>[]>('/admin/dish-audits').then((list) =>
      (list || []).map((raw) => ({
        taskId: String(raw.taskId ?? ''),
        dishId: sid(raw.dishId),
        kitchenId: sid(raw.kitchenId),
        dishName: String(raw.dishName ?? ''),
        kitchenName: String(raw.kitchenName ?? '')
      }))
    ),
  approve: (taskId: string) => post(`/admin/dish-audits/${taskId}/approve`),
  reject: (taskId: string, reason: string) => post(`/admin/dish-audits/${taskId}/reject`, { reason })
}
