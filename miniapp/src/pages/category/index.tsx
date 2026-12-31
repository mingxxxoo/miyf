import { Input, ScrollView, Text, View } from '@tarojs/components'
import Taro, { useDidHide, useDidShow, usePullDownRefresh, useReachBottom } from '@tarojs/taro'
import { useEffect, useRef, useState } from 'react'
import { useStableCallback } from '@/hooks/useStableCallback'
import DishCard from '@/components/DishCard'
import EmptyState from '@/components/EmptyState'
import Loading from '@/components/Loading'
import ServiceSwitcher, { DraftOrderBar } from '@/components/ServiceSwitcher'
import { CATEGORY_KEY, fetchCategories } from '@/api/category'
import { fetchDishes } from '@/api/dish'
import { fetchMyBinding } from '@/api/kitchen'
import { useAuthGuard } from '@/hooks/useAuthGuard'
import { useDraftDishActions } from '@/hooks/useDraftDishActions'
import MiniIcon from '@/components/MiniIcon'
import { PRODUCT_META, useProductStore } from '@/stores/productStore'
import { useUserStore } from '@/stores/userStore'
import type { Category, Dish } from '@/types'
import './index.scss'

const ALL = 'all'
const SEARCH_DEBOUNCE_MS = 400
const PAGE_SIZE = 20

export default function CategoryPage() {
  const { bootstrapping } = useAuthGuard({ required: false })
  const setProduct = useProductStore((s) => s.setProduct)
  const isLoggedIn = useUserStore((s) => s.isLoggedIn)
  const user = useUserStore((s) => s.user)
  const { selectedIds, toggleDish } = useDraftDishActions()
  const [activeId, setActiveId] = useState(ALL)
  const [categories, setCategories] = useState<Category[]>([])
  const [dishes, setDishes] = useState<Dish[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [needJoin, setNeedJoin] = useState(false)
  const [pending, setPending] = useState(false)
  const [rejected, setRejected] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [kitchenName, setKitchenName] = useState('')
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeIdRef = useRef(activeId)
  const keywordRef = useRef(keyword)
  const pageRef = useRef(1)
  const totalRef = useRef(0)
  const loadingMoreRef = useRef(false)
  const requestId = useRef(0)
  const waitingForAuth = useRef(false)
  const [compact, setCompact] = useState(false)

  activeIdRef.current = activeId
  keywordRef.current = keyword
  pageRef.current = page
  totalRef.current = total
  loadingMoreRef.current = loadingMore

  const showMenu = useStableCallback(() => {
    setProduct('kitchen')
    Taro.setNavigationBarTitle({ title: PRODUCT_META.kitchen.brand })
    waitingForAuth.current = bootstrapping
    if (bootstrapping) return
    const preferred = Taro.getStorageSync(CATEGORY_KEY) as string
    if (preferred) {
      setActiveId(preferred)
      Taro.removeStorageSync(CATEGORY_KEY)
      // 从首页进入指定分类时，清掉上次搜索，避免新分类被旧关键词过滤。
      setSearchInput('')
      setKeyword('')
      void loadData(preferred, '', 1, false)
    } else {
      void loadData(activeIdRef.current, keywordRef.current, 1, false)
    }
  })

  useDidShow(showMenu)
  useDidHide(() => {
    waitingForAuth.current = false
    setSearchInput(keywordRef.current)
    if (debounceRef.current) clearTimeout(debounceRef.current)
  })
  useEffect(() => {
    if (waitingForAuth.current && !bootstrapping) showMenu()
  }, [bootstrapping, showMenu])

  usePullDownRefresh(async () => {
    try {
      if (!bootstrapping) {
        await loadData(activeIdRef.current, keywordRef.current, 1, false)
      }
    } finally {
      Taro.stopPullDownRefresh()
    }
  })

  useReachBottom(() => {
    void loadMore()
  })

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  const loadData = async (categoryId: string, kw: string, pageNo: number, append: boolean) => {
    if (append && loadingMoreRef.current) return
    const id = ++requestId.current
    loadingMoreRef.current = append
    if (!isLoggedIn) {
      setNeedJoin(false)
      setDishes([])
      setLoading(false)
      return
    }
    if (user?.activeRole === 'CHEF' || (user?.chef && user?.activeRole !== 'DINER')) {
      setNeedJoin(false)
      setDishes([])
      setLoading(false)
      Taro.redirectTo({ url: '/pages/chef/index' })
      return
    }
    if (append) {
      setLoadingMore(true)
    } else {
      setLoading(true)
      setLoadError(false)
    }
    try {
      const binding = await fetchMyBinding()
      if (id !== requestId.current) return
      if (!binding || binding.status !== 'BOUND') {
        setNeedJoin(true)
        setPending(binding?.status === 'PENDING')
        setRejected(binding?.status === 'REJECTED')
        setRejectReason(binding?.rejectReason || '')
        setKitchenName(binding?.kitchenName || '')
        setDishes([])
        setTotal(0)
        setCategories([])
        return
      }
      setNeedJoin(false)
      setPending(false)
      setRejected(false)
      setRejectReason('')
      setKitchenName(binding.kitchenName || '')
      const [cats, result] = await Promise.all([
        append ? null : fetchCategories().catch(() => [] as Category[]),
        fetchDishes({
          categoryId: categoryId === ALL ? undefined : categoryId,
          keyword: kw.trim() || undefined,
          page: pageNo,
          rows: PAGE_SIZE
        })
      ])
      if (id !== requestId.current) return
      if (cats) setCategories(cats)
      const records = result.records || []
      const nextTotal = result.total ?? records.length
      setTotal(nextTotal)
      setPage(pageNo)
      setDishes((prev) => (append ? [...prev, ...records] : records))
    } catch {
      if (id !== requestId.current) return
      if (!append) {
        setDishes([])
        setTotal(0)
        setLoadError(true)
      } else {
        Taro.showToast({ title: '加载更多失败', icon: 'none' })
      }
    } finally {
      if (id === requestId.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }

  const loadMore = async () => {
    if (needJoin || loadingMoreRef.current || loading) return
    if (dishes.length >= totalRef.current) return
    await loadData(activeIdRef.current, keywordRef.current, pageRef.current + 1, true)
  }

  const handleSelect = (id: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setActiveId(id)
    setKeyword(searchInput)
    void loadData(id, searchInput, 1, false)
  }

  const applyKeyword = (value: string) => {
    setKeyword(value)
    void loadData(activeId, value, 1, false)
  }

  const onSearchInput = (value: string) => {
    setSearchInput(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      applyKeyword(value)
    }, SEARCH_DEBOUNCE_MS)
  }

  const onSearchConfirm = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    applyKeyword(searchInput)
  }

  const tabs: Category[] = [{ id: ALL, name: '全部' }, ...categories]
  const hasMore = dishes.length < total

  if (bootstrapping) {
    return <Loading fullscreen text="整理菜品柜…" />
  }

  if (loading && dishes.length === 0 && !categories.length && !keyword && !loadError && !needJoin) {
    return <Loading fullscreen text="整理菜品柜…" />
  }

  if (!isLoggedIn) {
    return (
      <View className="category-page">
        <EmptyState
          icon="ticket"
          title="登录后看专属菜单"
          description="胡闹厨房没有公开菜，加入厨师厨房后才能浏览。"
          actionText="去登录"
          onAction={() => Taro.navigateTo({ url: '/pages/login/index' })}
        />
      </View>
    )
  }

  if (needJoin) {
    return (
      <View className="category-page">
        <EmptyState
          icon="ticket"
          title={
            pending
              ? `等待「${kitchenName || '厨房'}」确认`
              : rejected
                ? `「${kitchenName || '厨房'}」未通过申请`
                : '先加入厨房'
          }
          description={
            pending
              ? '申请已提交，厨师确认后才能按分类看菜。'
              : rejected
                ? rejectReason
                  ? `原因：${rejectReason}。可换码重新申请。`
                  : '申请被拒绝。可换邀请码重新申请。'
                : '没有公开菜单。用邀请码绑定一位厨师后，才能按分类看菜。'
          }
          actionText={pending ? '查看首页' : '去加入厨房'}
          onAction={() =>
            pending ? Taro.switchTab({ url: '/pages/index/index' }) : Taro.navigateTo({ url: '/pages/join/index' })
          }
        />
      </View>
    )
  }

  return (
    <View className="category-page">
      <View className="category-page__nav">
        <ServiceSwitcher compact className="category-page__switch" />
        <View className="category-page__heading">
          <Text>厨房菜单</Text>
          <Text className="category-page__count-n">{loading ? '更新中' : `共 ${total} 道菜`}</Text>
        </View>
      </View>

      <View className="category-page__filters">
        <View className="category-page__toolbar">
          <View className="category-page__search">
            <MiniIcon name="search" tone="pine" size="sm" />
            <Input
              className="category-page__query"
              type="text"
              confirmType="search"
              placeholder="搜菜名或口味"
              value={searchInput}
              onInput={(e) => onSearchInput(e.detail.value)}
              onConfirm={onSearchConfirm}
            />
          </View>
          {searchInput && (
            <Text
              className="category-page__clear"
              onClick={() => {
                if (debounceRef.current) clearTimeout(debounceRef.current)
                setSearchInput('')
                applyKeyword('')
              }}
            >
              清空
            </Text>
          )}
          <View className="category-page__count-chip ck-pressable" onClick={() => setCompact(!compact)}>
            <MiniIcon name={compact ? 'image' : 'category'} size="sm" tone="pine" />
            <Text>{compact ? '大图' : '双列'}</Text>
          </View>
        </View>
        <ScrollView scrollX className="category-page__tabs" enhanced showScrollbar={false}>
          {tabs.map((cat) => (
            <View
              key={cat.id}
              className={`category-page__tab ck-pressable ${activeId === cat.id ? 'category-page__tab--active' : ''}`}
              onClick={() => handleSelect(cat.id)}
            >
              <Text>{cat.name}</Text>
            </View>
          ))}
        </ScrollView>
      </View>

      <View className="category-page__content">
        {loading ? (
          <Loading text="正在找菜…" />
        ) : loadError ? (
          <EmptyState
            icon="dish"
            title="加载失败"
            description="菜品列表暂时拉不下来，请重试"
            actionText="重试"
            onAction={() => void loadData(activeId, keyword, 1, false)}
          />
        ) : dishes.length === 0 ? (
          <EmptyState
            icon="dish"
            title="这一栏还没摆满"
            description={keyword.trim() ? '换个关键词试试，或者看看其他分类' : '换个分类看看，或者告诉厨房你想吃什么'}
          />
        ) : (
          <View className={compact ? 'category-page__grid' : 'category-page__list'}>
            {dishes.map((dish) => (
              <DishCard
                key={dish.id}
                dish={dish}
                variant={compact ? 'grid' : 'cover'}
                selected={selectedIds.has(dish.id)}
                onToggle={toggleDish}
              />
            ))}
          </View>
        )}
        {!loading && hasMore && (
          <View className="category-page__more ck-pressable" onClick={() => void loadMore()}>
            <Text>{loadingMore ? '加载中…' : '加载更多'}</Text>
          </View>
        )}
      </View>
      <DraftOrderBar />
    </View>
  )
}
