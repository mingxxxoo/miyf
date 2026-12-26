import {Image, Swiper, SwiperItem, Text, View} from '@tarojs/components'
import Taro, {useDidHide, useDidShow, usePullDownRefresh} from '@tarojs/taro'
import {useEffect, useMemo, useRef, useState} from 'react'
import {draftOrderFromText} from '@/api/ai'
import {CATEGORY_KEY} from '@/api/category'
import {fetchDishes, fetchRecommendDishes} from '@/api/dish'
import {fetchMyBinding} from '@/api/kitchen'
import AiPromptSheet from '@/components/AiPromptSheet'
import DishCard from '@/components/DishCard'
import EmptyState from '@/components/EmptyState'
import Loading from '@/components/Loading'
import MiniIcon from '@/components/MiniIcon'
import RecommendDishCard from '@/components/RecommendDishCard'
import ServiceSwitcher, {DraftOrderBar} from '@/components/ServiceSwitcher'
import {useAuthGuard} from '@/hooks/useAuthGuard'
import {useDraftDishActions} from '@/hooks/useDraftDishActions'
import {useOrderStore} from '@/stores/orderStore'
import {useProductStore} from '@/stores/productStore'
import {useUserStore} from '@/stores/userStore'
import type {Dish} from '@/types'
import './index.scss'

function MealGuide() {
  return (
    <View className='index-page__guide'>
      <View><MiniIcon name='ticket' tone='gold' /><Text>邀请码加入</Text></View>
      <View><MiniIcon name='bowl' tone='clay' /><Text>挑喜欢的菜</Text></View>
      <View><MiniIcon name='clock' tone='pine' /><Text>约好饭点</Text></View>
    </View>
  )
}

function openMenu(categoryId = 'all') {
  Taro.setStorageSync(CATEGORY_KEY, categoryId)
  Taro.switchTab({
    url: '/pages/category/index',
    fail: () => Taro.removeStorageSync(CATEGORY_KEY)
  })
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
  const [dishes, setDishes] = useState<Dish[]>([])
  const [slide, setSlide] = useState(0)
  const [batch, setBatch] = useState(0)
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

  const categories = useMemo(() => {
    const covers = new Map<string, Dish>()
    for (const dish of dishes) {
      if (!dish.categoryId || !dish.categoryName) continue
      const current = covers.get(dish.categoryId)
      if (!current || (!current.coverUrl && dish.coverUrl)) covers.set(dish.categoryId, dish)
    }
    return Array.from(covers.values()).slice(0, 4)
  }, [dishes])

  const moreDishes = useMemo(() => {
    const featured = new Set(recommended.map(dish => dish.id))
    return dishes.filter(dish => !featured.has(dish.id))
  }, [dishes, recommended])
  const visibleDishes = moreDishes.slice(batch * 4, batch * 4 + 4)

  const lowStockTip = useMemo(() => {
    const hot = dishes.find(
      (d) => d.stockType === 'LIMITED' && d.stock != null && d.stock > 0 && d.stock <= 2
    )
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
    Taro.setNavigationBarTitle({ title: '首页' })
    if (bootstrapping) return
    if (hasLoadedRef.current) {
      restoreScroll()
      return
    }
    void bootstrapHome()
  })

  useEffect(() => {
    if (bootstrapping) return
    if (!isLoggedIn) {
      hasLoadedRef.current = false
      setLoading(false)
      setDishes([])
      return
    }
    if (!hasLoadedRef.current) void bootstrapHome()
  }, [bootstrapping, isLoggedIn])

  usePullDownRefresh(async () => {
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
    setFailed(false)
    setLoading(true)
    try {
      const profile = (await refreshProfile()) || user
      if (!profile?.activeRole && !profile?.chef && !profile?.diner) {
        Taro.navigateTo({ url: '/pages/role/select' })
        return
      }
      if (profile?.activeRole === 'CHEF' || (profile?.chef && profile?.activeRole !== 'DINER')) {
        Taro.redirectTo({ url: '/pages/chef/index' })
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
          const [rec, page] = await Promise.all([
            fetchRecommendDishes(6).catch(() => [] as Dish[]),
            fetchDishes({ page: 1, rows: 20 })
          ])
          const all = page.records || []
          setBatch(0)
          setSlide(0)
          setDishes(
            rec.length ? [...rec, ...all.filter((d) => !rec.some((r) => r.id === d.id))] : all
          )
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
        const tip =
          result.unmatched?.[0]?.reason ||
          result.ambiguityNote ||
          '没匹配到在售菜品，请手动选菜'
        Taro.showToast({ title: tip.slice(0, 40), icon: 'none' })
        return
      }

      const unmatchedHint =
        result.unmatched?.length > 0 ? `，${result.unmatched.length} 项未匹配` : ''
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

  if (bootstrapping || (loading && !hasLoadedRef.current)) {
    return <Loading fullscreen text='打开冰箱看看…' />
  }

  if (!isLoggedIn) {
    return (
      <View className='index-page index-page--guest'>
        <View className='index-page__welcome'>
          <Text className='index-page__brand'>miyf　/　胡闹厨房</Text>
          <View className='index-page__plate'><View className='index-page__egg' /></View>
          <Text className='index-page__greeting'>一起吃顿家常饭</Text>
          <Text className='index-page__welcome-copy'>用邀请码加入家人的厨房，或自己掌勺。{'\n'}选好菜和时间，等大家一起开饭。</Text>
        </View>
        <MealGuide />
        <View className='index-page__enter ck-pressable' onClick={() => Taro.navigateTo({ url: '/pages/login/index' })}>
          登录，进入厨房 →
        </View>
      </View>
    )
  }

  if (failed) {
    return <EmptyState icon='dish' title='暂时没能打开厨房' actionText='重新加载' onAction={() => void bootstrapHome()} />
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
      <View className='index-page'>
        <View className='index-page__hero'>
          <ServiceSwitcher compact className='index-page__switch' />
          <Text className='index-page__greeting'>
            {pending
              ? '申请已提交，等厨师确认'
              : rejected
                ? '申请未通过'
                : rejectReason
                  ? '厨房暂不可用'
                  : `${nick}，先加入一位厨师的厨房`}
          </Text>
        </View>
        <View className='index-page__panel'>
          <EmptyState
            icon='ticket'
            title={title}
            description={desc}
            actionText={refreshOnly ? '刷新状态' : '去加入厨房'}
            onAction={() => refreshOnly
              ? void bootstrapHome()
              : Taro.navigateTo({ url: '/pages/join/index' })}
          />
        </View>
        {(!refreshOnly || pending) && <MealGuide />}
      </View>
    )
  }

  return (
    <View className='index-page'>
      <View className='index-page__hero'>
        <View className='index-page__top'>
          <ServiceSwitcher compact className='index-page__switch' />
          {kitchenName ? (
            <View className='index-page__kitchen-chip'>
              <MiniIcon name='kitchen' size='sm' tone='pine' />
              <Text className='index-page__kitchen-name'>{kitchenName}</Text>
            </View>
          ) : null}
        </View>

        <Text className='index-page__greeting'>今天吃点什么？</Text>
        <Text className='index-page__subtitle'>
          {nick}，选几道喜欢的菜，一起开饭。
        </Text>

        <View className='index-page__shortcuts'>
          <View className='index-page__menu ck-pressable' onClick={() => openMenu()}>
            <MiniIcon name='recipe' size='sm' tone='white' />
            <Text>浏览菜单</Text>
          </View>
          <View className='index-page__ai-ask ck-pressable' onClick={() => setAiOpen(true)}>
            <MiniIcon name='spark' size='sm' tone='pine' />
            <Text>说句话点菜</Text>
          </View>
        </View>
      </View>

      {categories.length > 1 && (
        <View className='index-page__categories'>
          {categories.map(dish => (
            <View key={dish.categoryId} className='index-page__category ck-pressable'
              onClick={() => openMenu(dish.categoryId)}>
              {dish.coverUrl
                ? <Image className='index-page__cover' src={dish.coverUrl} mode='aspectFill' />
                : <MiniIcon name='bowl' tone='pine' />}
              <Text>{dish.categoryName}</Text>
            </View>
          ))}
        </View>
      )}

      <View className='index-page__section'>
        <View className='index-page__sec-row'>
          <Text className='index-page__section-title'>{recommended[0]?.recommend ? '今日推荐' : '今日菜单'}</Text>
          <Text
            className='index-page__sec-more'
            onClick={() => openMenu()}
          >
            全部菜品 ›
          </Text>
        </View>

        {!recommended.length ? (
          <View className='index-page__panel'>
            <EmptyState icon='dish' title='厨房还没上菜' description='厨师上架后，菜单会显示在这里。'
              actionText={loading ? '刷新中…' : '刷新菜单'} onAction={() => void bootstrapHome()} />
          </View>
        ) : (
          <>
            <Swiper className='index-page__gallery' current={currentSlide}
              onChange={event => setSlide(event.detail.current)}>
              {recommended.map((dish) => (
                <SwiperItem key={dish.id}>
                  <RecommendDishCard dish={dish} variant='hero' onOpen={openDish} selected={selectedIds.has(dish.id)} onToggle={toggleDish} />
                </SwiperItem>
              ))}
            </Swiper>
            {recommended.length > 1 && (
              <View className='index-page__previews'>
                {recommended.map((dish, index) => (
                  <View
                    key={dish.id}
                    id={`preview-${index}`}
                    className={`index-page__preview ck-pressable ${index === currentSlide ? 'is-current' : ''}`}
                    ariaRole='button'
                    ariaLabel={`${index === currentSlide ? '当前推荐' : '切换到'}${dish.name}`}
                    onClick={() => setSlide(index)}
                  >
                    {dish.coverUrl
                      ? <Image className='index-page__thumb' src={dish.coverUrl} mode='aspectFill' />
                      : <MiniIcon name='dish' tone='pine' size='sm' />}
                    {selectedIds.has(dish.id) && (
                      <View className='index-page__picked'><MiniIcon name='check' tone='white' size='sm' /></View>
                    )}
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {lowStockTip ? (
          <View className='index-page__warn'>
            <MiniIcon name='alert' size='sm' tone='muted' />
            <Text className='index-page__warn-txt'>{lowStockTip}</Text>
          </View>
        ) : null}
      </View>

      {moreDishes.length > 0 && (
        <View className='index-page__section'>
          <View className='index-page__sec-row'>
            <Text className='index-page__section-title'>再挑几道</Text>
            {moreDishes.length > 4 && (
              <Text className='index-page__sec-more ck-pressable'
                onClick={() => setBatch(value => (value + 1) % Math.ceil(moreDishes.length / 4))}>
                换一批
              </Text>
            )}
          </View>
          <View className='index-page__grid'>
            {visibleDishes.map(dish => (
              <DishCard key={dish.id} dish={dish} variant='grid'
                selected={selectedIds.has(dish.id)} onToggle={toggleDish} />
            ))}
          </View>
        </View>
      )}
      {!selectedIds.size && (
        <View className='index-page__orders ck-pressable' onClick={() => Taro.switchTab({ url: '/pages/order/index' })}>
          <MiniIcon name='order' tone='pine' />
          <Text>查看我的预约</Text>
          <MiniIcon name='chevron' tone='pine' size='sm' />
        </View>
      )}
      <DraftOrderBar />

      <AiPromptSheet
        visible={aiOpen}
        title='说句话点菜'
        hint='只匹配当前厨房在售菜品，生成预约草稿，不会自动提交。'
        placeholder='例如：明天中午两个人，想吃清淡点，来个鱼和素菜，少辣'
        submitting={aiSubmitting}
        text={aiText}
        onTextChange={setAiText}
        onClose={() => setAiOpen(false)}
        onSubmit={() => void runAiOrderDraft()}
      />
    </View>
  )
}
