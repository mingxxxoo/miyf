import { Input, ScrollView, Swiper, SwiperItem, Text, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, usePullDownRefresh, useReachBottom } from '@tarojs/taro'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStableCallback } from '@/hooks/useStableCallback'
import { draftOrderFromText } from '@/api/ai'
import { CATEGORY_KEY, fetchCategories } from '@/api/category'
import ChefHome from '@/pages/chef/ChefHome'
import { fetchDishes, fetchRecommendDishes } from '@/api/dish'
import { fetchMyBinding } from '@/api/kitchen'
import AiPromptSheet from '@/components/AiPromptSheet'
import DishCard from '@/components/DishCard'
import EmptyState from '@/components/EmptyState'
import Loading from '@/components/Loading'
import MiniIcon from '@/components/MiniIcon'
import RecommendDishCard from '@/components/RecommendDishCard'
import ServiceSwitcher, { DraftOrderBar } from '@/components/ServiceSwitcher'
import { useAuthGuard } from '@/hooks/useAuthGuard'
import { useDraftDishActions } from '@/hooks/useDraftDishActions'
import { useOrderStore } from '@/stores/orderStore'
import { useProductStore } from '@/stores/productStore'
import { useUserStore } from '@/stores/userStore'
import type { Category, Dish } from '@/types'
import './index.scss'

function BreakfastPlate() {
  return (
    <View className="index-page__plate">
      <View className="index-page__egg" />
    </View>
  )
}

function MealGuide() {
  return (
    <View className="index-page__guide">
      <View>
        <MiniIcon name="ticket" tone="gold" />
        <Text>邀请码加入</Text>
      </View>
      <View>
        <MiniIcon name="bowl" tone="clay" />
        <Text>挑喜欢的菜</Text>
      </View>
      <View>
        <MiniIcon name="clock" tone="pine" />
        <Text>约好饭点</Text>
      </View>
    </View>
  )
}

const PAGE_SIZE = 20

function scrollToMenu() {
  Taro.nextTick(() => Taro.pageScrollTo({ selector: '#menu-start', duration: 220 }))
}

export default function IndexPage() {
  const { bootstrapping } = useAuthGuard({ required: false })
  const setProduct = useProductStore((s) => s.setProduct)
  const user = useUserStore((s) => s.user)
  const isLoggedIn = useUserStore((s) => s.isLoggedIn)
  const refreshProfile = useUserStore((s) => s.refreshProfile)
  const { selectedIds, toggleDish } = useDraftDishActions()
  const applyAiDraft = useOrderStore((s) => s.applyAiDraft)
  const [loading, setLoading] = useState(true)
  const [chefReady, setChefReady] = useState(false)
  const showChef = chefReady && isLoggedIn && user?.chef && user.activeRole === 'CHEF'
  const [dishes, setDishes] = useState<Dish[]>([])
  const [slide, setSlide] = useState(0)
  const [categories, setCategories] = useState<Category[]>([])
  const [activeId, setActiveId] = useState('all')
  const [search, setSearch] = useState('')
  const [grid, setGrid] = useState(true)
  const [showBackToRecommend, setShowBackToRecommend] = useState(false)
  const [menu, setMenu] = useState<Dish[]>([])
  const [menuState, setMenuState] = useState<'idle' | 'loading' | 'error' | 'end'>('end')
  const requestId = useRef(0)
  const nextPage = useRef(0)
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)
  const [kitchenName, setKitchenName] = useState('')
  const [needJoin, setNeedJoin] = useState(false)
  const [pending, setPending] = useState(false)
  const [rejected, setRejected] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [aiOpen, setAiOpen] = useState(false)
  const [aiText, setAiText] = useState('')
  const [aiSubmitting, setAiSubmitting] = useState(false)
  const hasLoadedRef = useRef(false)
  const scrollTopRef = useRef(0)

  const recommended = useMemo(() => {
    const marked = dishes.filter((d) => d.recommend)
    return marked.length ? marked.slice(0, 6) : dishes.slice(0, dishes.length > 4 ? 3 : 1)
  }, [dishes])
  const currentSlide = slide < recommended.length ? slide : 0
  const visibleCategoryId = activeId === 'all' ? categories[0]?.id : activeId

  const applyPage = (records: Dish[], total: number, page: number) => {
    setMenu((prev) => {
      if (page === 1) return records
      const seen = new Set(prev.map((dish) => dish.id))
      return prev.concat(records.filter((dish) => !seen.has(dish.id)))
    })
    nextPage.current = records.length && page * PAGE_SIZE < total ? page + 1 : 0
    setMenuState(nextPage.current ? 'idle' : 'end')
  }

  const loadMenu = async (categoryId: string, keyword: string, page: number) => {
    if (!page || busy.current) return
    const id = ++requestId.current
    nextPage.current = 0
    setMenuState('loading')
    try {
      const result = await fetchDishes({ categoryId, keyword: keyword.trim(), page, rows: PAGE_SIZE })
      if (id === requestId.current) applyPage(result.records || [], result.total, page)
    } catch {
      if (id !== requestId.current) return
      nextPage.current = page
      setMenuState('error')
    }
  }

  const filterMenu = (categoryId: string, value: string, typing = false) => {
    if (busy.current) return
    if (debounce.current) clearTimeout(debounce.current)
    setActiveId(categoryId)
    setSearch(value)
    setMenu([])
    nextPage.current = 0
    // 输入防抖期间也要使上一次筛选的响应失效。
    requestId.current++
    setMenuState('loading')
    if (typing) {
      debounce.current = setTimeout(() => void loadMenu(categoryId, value, 1), 350)
    } else {
      void loadMenu(categoryId, value, 1)
    }
  }

  const browseCategory = (categoryId: string, keyword = '') => {
    if (categoryId !== activeId || keyword !== search || menuState === 'error') {
      filterMenu(categoryId, keyword)
    }
    scrollToMenu()
  }

  useEffect(
    () => () => {
      if (debounce.current) clearTimeout(debounce.current)
    },
    []
  )

  useReachBottom(() => {
    if (menuState === 'idle' && isLoggedIn && !needJoin) void loadMenu(activeId, search, nextPage.current)
  })

  const lowStockTip = useMemo(() => {
    const hot = dishes.find((d) => d.stockType === 'LIMITED' && d.stock != null && d.stock > 0 && d.stock <= 2)
    if (!hot) return ''
    return `${hot.name}即将约满`
  }, [dishes])

  const saveScroll = () => {
    try {
      Taro.createSelectorQuery()
        .selectViewport()
        .scrollOffset()
        .exec((res) => {
          const top = res?.[0]?.scrollTop
          if (typeof top === 'number') scrollTopRef.current = top
        })
    } catch {
      // ignore
    }
  }

  const restoreScroll = () => {
    const top = scrollTopRef.current
    if (top <= 0) return
    setTimeout(() => {
      Taro.pageScrollTo({ scrollTop: top, duration: 0 })
    }, 30)
  }

  useDidHide(() => {
    saveScroll()
  })

  useDidShow(() => {
    setProduct('kitchen')
    if (!isLoggedIn) Taro.setNavigationBarTitle({ title: '开饭啦' })
    if (bootstrapping) return
    // 首页是缓存的 tab，切换身份或从健康服务返回时优先检查当前身份。
    if (user?.activeRole === 'CHEF') hasLoadedRef.current = false
    if (hasLoadedRef.current) {
      if (Taro.getStorageSync(CATEGORY_KEY)) {
        Taro.removeStorageSync(CATEGORY_KEY)
        filterMenu('all', '')
        scrollToMenu()
        return
      }
      restoreScroll()
      return
    }
    void bootstrapHome()
  })

  const loadOnLogin = useStableCallback(() => bootstrapHome())
  useEffect(() => {
    if (bootstrapping) return
    if (!isLoggedIn) {
      hasLoadedRef.current = false
      setLoading(false)
      setDishes([])
      return
    }
    if (!hasLoadedRef.current) void loadOnLogin()
  }, [bootstrapping, isLoggedIn, loadOnLogin])

  usePullDownRefresh(async () => {
    if (showChef) return
    try {
      if (!bootstrapping) await bootstrapHome()
    } finally {
      Taro.stopPullDownRefresh()
    }
  })

  const bootstrapHome = async () => {
    if (!isLoggedIn) {
      setLoading(false)
      hasLoadedRef.current = false
      return
    }
    if (busy.current) return
    busy.current = true
    if (debounce.current) clearTimeout(debounce.current)
    requestId.current++
    setFailed(false)
    setLoading(true)
    try {
      const profile = (await refreshProfile()) || user
      // 保留原生 tabBar，身份刷新完成后只更新本页内容。
      const chef = Boolean(profile?.chef && profile.activeRole === 'CHEF')
      setChefReady(chef)
      if (chef) {
        hasLoadedRef.current = false
        return
      }
      if (!profile?.activeRole && !profile?.chef && !profile?.diner) {
        Taro.navigateTo({ url: '/pages/role/select' })
        return
      }
      const binding = await fetchMyBinding()
      if (!binding || binding.status !== 'BOUND') {
        setNeedJoin(true)
        setPending(binding?.status === 'PENDING')
        setRejected(binding?.status === 'REJECTED')
        setRejectReason(binding?.rejectReason || '')
        setDishes([])
        setKitchenName(binding?.kitchenName || '')
      } else {
        setNeedJoin(false)
        setPending(false)
        setRejected(false)
        setRejectReason('')
        setKitchenName(binding.kitchenName || '')
        try {
          const [rec, page, cats] = await Promise.all([
            fetchRecommendDishes(6).catch(() => [] as Dish[]),
            fetchDishes({ page: 1, rows: PAGE_SIZE }),
            fetchCategories().catch(() => [] as Category[])
          ])
          const all = page.records || []
          setCategories(cats)
          setActiveId('all')
          setSearch('')
          applyPage(all, page.total, 1)
          setSlide(0)
          setDishes(rec.length ? [...rec, ...all.filter((d) => !rec.some((r) => r.id === d.id))] : all)
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err || '')
          if (/停业|封禁|暂不可用/i.test(msg)) {
            setNeedJoin(true)
            setDishes([])
            setKitchenName(binding.kitchenName || '')
            setRejectReason(msg)
          } else {
            throw err
          }
        }
      }
      hasLoadedRef.current = binding?.status === 'BOUND'
    } catch {
      setFailed(true)
      hasLoadedRef.current = false
    } finally {
      busy.current = false
      setLoading(false)
      if (hasLoadedRef.current && Taro.getStorageSync(CATEGORY_KEY)) {
        Taro.removeStorageSync(CATEGORY_KEY)
        scrollToMenu()
      }
    }
  }

  const openDish = (dish: Dish) => {
    saveScroll()
    Taro.navigateTo({ url: `/pages/dish/detail?id=${dish.id}` })
  }

  const runAiOrderDraft = async () => {
    const text = aiText.trim()
    if (!text) {
      Taro.showToast({ title: '请先说一句想吃的', icon: 'none' })
      return
    }
    if (needJoin) {
      Taro.showToast({ title: '请先加入厨房', icon: 'none' })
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
        const tip = result.unmatched?.[0]?.reason || result.ambiguityNote || '没匹配到在售菜品，请手动选菜'
        Taro.showToast({ title: tip.slice(0, 40), icon: 'none' })
        return
      }

      const unmatchedHint = result.unmatched?.length > 0 ? `，${result.unmatched.length} 项未匹配` : ''
      Taro.showToast({
        title: `已生成草稿 ${result.items.length} 样${unmatchedHint}`,
        icon: 'none'
      })
      Taro.switchTab({ url: '/pages/order/index' })
    } catch {
      // request 层已 toast
    } finally {
      setAiSubmitting(false)
    }
  }

  const nick = user?.nickname || user?.username || '朋友'

  const hasMenu = isLoggedIn && !showChef && !bootstrapping && !failed && !needJoin && dishes.length > 0
  useEffect(() => {
    const page = Taro.getCurrentInstance().page
    if (!hasMenu || !page) return
    const observer = Taro.createIntersectionObserver(page, { initialRatio: 1 })
    // 排除吸顶搜索栏遮挡的 104rpx，推荐区完全离开可视范围后才显示入口。
    const controlsHeight = Math.ceil((Taro.getWindowInfo().windowWidth * 104) / 750)
    Taro.nextTick(() => {
      observer
        .relativeToViewport({ top: -controlsHeight })
        .observe('.index-page__section', (res) => setShowBackToRecommend(res.intersectionRatio === 0))
    })
    return () => observer.disconnect()
  }, [hasMenu])

  if (showChef) return <ChefHome />

  if (bootstrapping || (loading && !hasLoadedRef.current)) {
    return <Loading fullscreen text="打开冰箱看看…" />
  }

  if (!isLoggedIn) {
    return (
      <View className="index-page index-page--guest">
        <View className="index-page__welcome">
          <Text className="index-page__brand">开饭啦</Text>
          <BreakfastPlate />
          <Text className="index-page__greeting">一起吃顿家常饭</Text>
          <Text className="index-page__welcome-copy">用邀请码加入家人的厨房，或自己掌勺。</Text>
          <View
            className="index-page__enter ck-pressable"
            ariaRole="button"
            onClick={() => Taro.navigateTo({ url: '/pages/login/index' })}
          >
            登录，进入厨房 →
          </View>
        </View>
        <MealGuide />
      </View>
    )
  }

  if (failed) {
    return (
      <EmptyState icon="dish" title="暂时没能打开厨房" actionText="重新加载" onAction={() => void bootstrapHome()} />
    )
  }

  if (needJoin) {
    const refreshOnly = pending || (Boolean(rejectReason) && !rejected)
    const title = pending
      ? `等待「${kitchenName}」确认`
      : rejected
        ? `「${kitchenName || '厨房'}」未通过申请`
        : rejectReason
          ? kitchenName || '厨房暂不可用'
          : '向厨师要一个邀请码'
    const desc = pending
      ? '厨师通过申请后，就能查看菜单、挑菜和预约用餐。'
      : rejected
        ? rejectReason
          ? `原因：${rejectReason}。可换码重新申请，或联系厨师。`
          : '申请被拒绝。可换邀请码重新申请，或联系厨师。'
        : rejectReason
          ? rejectReason
          : '一位食客同时只能绑定一位厨师。用邀请码、链接加入后才能看菜和下单。'
    return (
      <View className="index-page">
        <View className="index-page__hero">
          <ServiceSwitcher compact className="index-page__switch" />
          <Text className="index-page__greeting">
            {pending
              ? '申请已提交，等厨师确认'
              : rejected
                ? '申请未通过'
                : rejectReason
                  ? '厨房暂不可用'
                  : `${nick}，先加入一位厨师的厨房`}
          </Text>
        </View>
        <View className="index-page__panel">
          <EmptyState
            icon="ticket"
            title={title}
            description={desc}
            actionText={refreshOnly ? '刷新状态' : '去加入厨房'}
            onAction={() => (refreshOnly ? void bootstrapHome() : Taro.navigateTo({ url: '/pages/join/index' }))}
          />
        </View>
        {(!refreshOnly || pending) && <MealGuide />}
      </View>
    )
  }

  return (
    <View className={`index-page${selectedIds.size ? ' index-page--with-draft' : ''}`}>
      <View className="index-page__top">
        <ServiceSwitcher compact className="index-page__switch" />
        {kitchenName ? (
          <View className="index-page__kitchen-chip">
            <MiniIcon name="kitchen" size="sm" tone="pine" />
            <Text className="index-page__kitchen-name">{kitchenName}</Text>
          </View>
        ) : null}
      </View>

      <View className="index-page__controls">
        {dishes.length > 0 && (
          <View className="index-page__search">
            <MiniIcon name="search" size="sm" tone="pine" />
            <Input
              className="index-page__input"
              placeholder="搜菜名或口味"
              confirmType="search"
              value={search}
              disabled={loading}
              onFocus={scrollToMenu}
              onInput={(event) => filterMenu(activeId, event.detail.value, true)}
              onConfirm={(event) => filterMenu(activeId, event.detail.value)}
            />
            {!!search && (
              <Text className="index-page__clear" onClick={() => browseCategory(activeId)}>
                清空
              </Text>
            )}
          </View>
        )}
        <View className="index-page__ai-ask ck-pressable" onClick={() => setAiOpen(true)}>
          <MiniIcon name="spark" size="sm" tone="white" />
          <Text>说句话点菜</Text>
        </View>
      </View>

      <View className="index-page__section">
        <View className="index-page__sec-row">
          <View className="index-page__heading">
            <Text className="index-page__section-title">今日推荐</Text>
            {recommended.length > 1 && (
              <Text className="index-page__counter">
                {currentSlide + 1} / {recommended.length}
              </Text>
            )}
          </View>
          {!!dishes.length && (
            <Text className="index-page__sec-more" onClick={() => browseCategory('all')}>
              全部菜品 ›
            </Text>
          )}
        </View>

        {!recommended.length ? (
          <View className="index-page__panel">
            <EmptyState
              icon="dish"
              title="厨房还没上菜"
              description="厨师上架后，菜单会显示在这里。"
              actionText={loading ? '刷新中…' : '刷新菜单'}
              onAction={() => void bootstrapHome()}
            />
          </View>
        ) : (
          <Swiper
            className="index-page__gallery"
            current={currentSlide}
            onChange={(event) => setSlide(event.detail.current)}
          >
            {recommended.map((dish) => (
              <SwiperItem key={dish.id}>
                <RecommendDishCard
                  dish={dish}
                  variant="hero"
                  onOpen={openDish}
                  selected={selectedIds.has(dish.id)}
                  onToggle={toggleDish}
                />
              </SwiperItem>
            ))}
          </Swiper>
        )}

        {lowStockTip ? (
          <View className="index-page__warn">
            <MiniIcon name="alert" size="sm" tone="muted" />
            <Text className="index-page__warn-txt">{lowStockTip}</Text>
          </View>
        ) : null}
      </View>

      {dishes.length > 0 && (
        <View className="index-page__catalog">
          <View className="index-page__anchor" id="menu-start" />
          <View className="index-page__filters">
            <View className="index-page__filter-row">
              <View
                className={`index-page__tab index-page__all ${activeId === 'all' ? 'is-active' : ''}`}
                ariaRole="button"
                onClick={() => browseCategory('all', search)}
              >
                全部
              </View>
              <ScrollView
                scrollX
                className="index-page__tabs"
                scrollIntoView={visibleCategoryId ? `cat-${visibleCategoryId}` : undefined}
              >
                {categories.map((cat) => (
                  <Text
                    key={cat.id}
                    id={`cat-${cat.id}`}
                    className={`index-page__tab ${activeId === cat.id ? 'is-active' : ''}`}
                    onClick={() => browseCategory(cat.id, search)}
                  >
                    {cat.name}
                  </Text>
                ))}
              </ScrollView>
              {showBackToRecommend && (
                <View
                  className="index-page__back ck-pressable"
                  ariaRole="button"
                  ariaLabel="返回今日推荐"
                  onClick={() => Taro.pageScrollTo({ scrollTop: 0, duration: 260 })}
                >
                  <Text>↑ 推荐</Text>
                </View>
              )}
              <View
                className="index-page__layout ck-pressable"
                ariaRole="button"
                ariaLabel={grid ? '切换大图' : '切换双列'}
                onClick={() => setGrid(!grid)}
              >
                <MiniIcon name={grid ? 'image' : 'category'} tone="pine" size="sm" />
                <Text>{grid ? '大图' : '双列'}</Text>
              </View>
            </View>
          </View>
          <View className={grid ? 'index-page__grid' : 'index-page__list'}>
            {menu.map((dish) => (
              <DishCard
                key={dish.id}
                dish={dish}
                variant={grid ? 'grid' : 'cover'}
                selected={selectedIds.has(dish.id)}
                onToggle={toggleDish}
              />
            ))}
          </View>
          {menuState === 'end' && !menu.length ? (
            <EmptyState
              icon="dish"
              title="没有匹配的菜品"
              actionText="查看全部"
              onAction={() => filterMenu('all', '')}
            />
          ) : (
            <View className="index-page__more" onClick={() => void loadMenu(activeId, search, nextPage.current)}>
              {menuState === 'loading'
                ? '正在加载…'
                : menuState === 'error'
                  ? '加载失败，点击重试'
                  : menuState === 'idle'
                    ? '加载更多菜品'
                    : '已展示全部菜品'}
            </View>
          )}
        </View>
      )}
      {!selectedIds.size && (
        <View className="index-page__orders ck-pressable" onClick={() => Taro.switchTab({ url: '/pages/order/index' })}>
          <MiniIcon name="order" tone="pine" />
          <Text>查看我的预约</Text>
          <MiniIcon name="chevron" tone="pine" size="sm" />
        </View>
      )}
      <DraftOrderBar />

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
