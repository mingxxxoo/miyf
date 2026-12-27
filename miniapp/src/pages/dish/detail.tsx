import {Button, Image, ScrollView, Text, View} from '@tarojs/components'
import Taro, {useDidShow, useRouter} from '@tarojs/taro'
import {useRef, useState} from 'react'
import StarRating from '@/components/StarRating'
import RecipeStep from '@/components/RecipeStep'
import DishToggle from '@/components/DishToggle'
import IngredientIcon from '@/components/IngredientIcon'
import MiniIcon from '@/components/MiniIcon'
import Loading from '@/components/Loading'
import EmptyState from '@/components/EmptyState'
import {fetchDishComments, fetchDishDetail, fetchDishRecipe} from '@/api/dish'
import {useDraftDishActions} from '@/hooks/useDraftDishActions'
import {useUserStore} from '@/stores/userStore'
import type {Comment, Dish, Recipe} from '@/types'
import {DIFFICULTY_LABEL} from '@/utils/format'
import {toResourceUrlOrEmpty} from '@/utils/resourceUrl'
import './detail.scss'

function isNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '')
  return /不存在|找不到|404|NOT_FOUND/i.test(msg)
}

function isBindingRequiredError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '')
  return /请先加入厨房|BINDING_REQUIRED|41013/i.test(msg)
}

function formatNutrition(nutrition?: Record<string, unknown>): string {
  if (!nutrition || typeof nutrition !== 'object') return ''
  return Object.entries(nutrition)
    .filter(([, v]) => v != null && String(v).trim() !== '')
    .map(([k, v]) => `${k} ${v}`)
    .join(' · ')
}

function avatarLetter(name?: string): string {
  const n = (name || '厨').trim()
  return n.slice(0, 1) || '厨'
}

function avatarTone(name?: string): string {
  const tones = ['#F07B1F', '#18A885', '#4A90D9', '#D99426', '#E15A4B']
  const s = name || ''
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h + s.charCodeAt(i) * (i + 1)) % tones.length
  return tones[h]
}

export default function DishDetailPage() {
  const router = useRouter()
  const dishId = router.params.id || ''
  const {selectedIds, toggleDish} = useDraftDishActions()
  const isLoggedIn = useUserStore((s) => s.isLoggedIn)
  const requireLogin = useUserStore((s) => s.requireLogin)

  const [loading, setLoading] = useState(Boolean(dishId))
  const [loadError, setLoadError] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [needJoin, setNeedJoin] = useState(false)
  const [dish, setDish] = useState<Dish | null>(null)
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [comments, setComments] = useState<Comment[] | null>(null)
  const detailRequest = useRef(0)

  useDidShow(() => {
    if (dishId) void loadDetail(dishId)
  })

  const soldOut =
    dish?.stockType === 'LIMITED' && (dish.stock == null || dish.stock <= 0)

  const loadDetail = async (id: string) => {
    const request = ++detailRequest.current
    setLoading(true)
    setLoadError(false)
    setNotFound(false)
    setNeedJoin(false)
    setRecipe(null)
    setComments(null)
    try {
      const dishRequest = fetchDishDetail(id)
      const recipeRequest = fetchDishRecipe(id)
      const commentsRequest = fetchDishComments(id, { page: 1, rows: 10, sortMode: 'latest' })
        .then((page) => page.records || [], () => [])

      // 封面只依赖菜品详情，可在菜谱和评价返回前开始加载。
      const detail = await dishRequest
      if (request !== detailRequest.current) return
      setDish(detail)
      void recipeRequest.then((nextRecipe) => {
        if (request === detailRequest.current) setRecipe(nextRecipe)
      })
      void commentsRequest.then((nextComments) => {
        if (request === detailRequest.current) setComments(nextComments)
      })
    } catch (err) {
      if (request !== detailRequest.current) return
      setDish(null)
      if (isBindingRequiredError(err)) {
        setNeedJoin(true)
      } else if (isNotFoundError(err)) {
        setNotFound(true)
      } else {
        setLoadError(true)
      }
    } finally {
      if (request === detailRequest.current) setLoading(false)
    }
  }

  const previewImages = (urls: string[], current: string) => {
    const list = urls.filter(Boolean)
    if (!list.length) return
    void Taro.previewImage({ urls: list, current }).catch(() => {
      Taro.showToast({ title: '图片预览失败，请重试', icon: 'none' })
    })
  }

  const handleReserve = async () => {
    if (!dish) return
    if (soldOut) {
      Taro.showToast({ title: '今日已约满', icon: 'none' })
      return
    }
    if (!isLoggedIn) {
      const ok = await requireLogin()
      if (!ok) return
    }
    if (!selectedIds.has(dish.id)) toggleDish(dish)
    Taro.switchTab({ url: '/pages/order/index' })
  }

  if (loading) {
    return <Loading fullscreen text='端上这道菜…' />
  }

  if (needJoin) {
    return (
      <EmptyState
        icon='ticket'
        title='先加入厨房'
        description='没有公开菜品。绑定厨师后才能查看详情与预约。'
        actionText='去加入厨房'
        onAction={() => Taro.navigateTo({ url: '/pages/join/index' })}
      />
    )
  }

  if (loadError) {
    return (
      <EmptyState
        icon='empty'
        title='加载失败'
        description='菜品详情暂时拉不下来，请检查网络后重试'
        actionText='重试'
        onAction={() => dishId && void loadDetail(dishId)}
      />
    )
  }

  if (notFound || !dish) {
    return (
      <EmptyState
        icon='dish'
        title='找不到这道菜'
        description='可能已下架，换一道尝尝'
        actionText='回首页'
        onAction={() => Taro.switchTab({ url: '/pages/index/index' })}
      />
    )
  }

  const hasRating = dish.ratingCount != null && dish.ratingCount > 0 && dish.rating != null
  const gallery = Array.from(new Set((dish.images || []).map(toResourceUrlOrEmpty).filter(Boolean)))
  const showGallery = gallery.length > 1
  const nutritionText = formatNutrition(recipe?.nutrition)
  const prepMinutes = recipe?.prepareMinutes ?? dish.prepMinutes
  const cookMinutes = recipe?.cookMinutes
  const duration =
    cookMinutes != null
      ? cookMinutes
      : prepMinutes != null
        ? prepMinutes
        : null

  const chips: { text: string; ok?: boolean }[] = []
  if (soldOut) chips.push({ text: '今日已约满', ok: false })
  if (dish.categoryName) chips.push({ text: dish.categoryName })
  if (recipe?.difficulty) chips.push({ text: `难度 · ${DIFFICULTY_LABEL[recipe.difficulty] || recipe.difficulty}` })
  if (dish.tags?.length) {
    dish.tags.slice(0, 2).forEach((t) => chips.push({ text: t }))
  }
  chips.push({ text: '可备注口味' })

  const ingredientCapsules = [...(recipe?.ingredients || []), ...(recipe?.seasonings || [])]

  return (
    <View className='dish-detail'>
      <Image
        className='dish-detail__cover'
        src={dish.coverUrl}
        mode='aspectFill'
        onClick={() => {
          const cover = dish.coverUrl
          const urls = cover && !gallery.includes(cover) ? [cover, ...gallery] : gallery
          if (urls.length) previewImages(urls, cover || urls[0])
        }}
      />
      {showGallery && (
        <ScrollView scrollX className='dish-detail__gallery' enhanced showScrollbar={false}>
          {gallery.map((src) => (
            <Image
              key={src}
              className='dish-detail__gallery-item'
              src={src}
              mode='aspectFill'
              lazyLoad
              onClick={() => previewImages(gallery, src)}
            />
          ))}
        </ScrollView>
      )}

      <View className='dish-detail__body' style={showGallery ? {marginTop: 0} : undefined}>
        <View className='dish-detail__title-row'>
          <Text className='dish-detail__name'>{dish.name}</Text>
          {dish.recommend ? (
            <Text className='dish-detail__rec-pill'>厨师推荐</Text>
          ) : null}
        </View>

        {dish.subtitle && <Text className='dish-detail__desc'>{dish.subtitle}</Text>}

        <View className='dish-detail__meta'>
          {hasRating ? (
            <Text className='dish-detail__meta-item'>
              <Text className='dish-detail__meta-star'>★{dish.rating}</Text>
              （{dish.ratingCount} 条评价）
            </Text>
          ) : (
            <Text className='dish-detail__meta-item'>暂无评分</Text>
          )}
          {duration != null ? (
            <Text className='dish-detail__meta-item'>约 {duration} 分钟</Text>
          ) : null}
        </View>

        {chips.length > 0 && (
          <View className='dish-detail__chips'>
            {chips.map((c) => (
              <Text
                key={c.text}
                className={`dish-detail__chip${c.ok ? ' dish-detail__chip--ok' : ''}`}
              >
                {c.text}
              </Text>
            ))}
          </View>
        )}

        {dish.description && dish.description !== dish.subtitle ? (
          <Text className='dish-detail__desc'>{dish.description}</Text>
        ) : null}
      </View>

      <View className='dish-detail__nav'>
        {recipe && <Text onClick={() => Taro.pageScrollTo({selector: '#materials', duration: 200})}>食材</Text>}
        {!!recipe?.steps.length && <Text onClick={() => Taro.pageScrollTo({selector: '#method', duration: 200})}>做法</Text>}
        <Text onClick={() => Taro.pageScrollTo({selector: '#reviews', duration: 200})}>食客评价 ↓</Text>
      </View>
      {recipe && (
        <View id='materials' className='dish-detail__card'>
          <Text className='dish-detail__section-title'>食材</Text>
          {ingredientCapsules.length > 0 ? (
            <View className='dish-detail__ing-grid'>
              {ingredientCapsules.map((item, index) => (
                <View key={index} className='dish-detail__ing-chip'>
                  <IngredientIcon name={item.name} iconKey={item.iconKey} category={index >= (recipe?.ingredients?.length || 0) ? '调料' : ''} />
                  <Text>{item.name}{item.amount ? ` ${item.amount}` : ''}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text className='dish-detail__muted'>厨师暂未填写食材</Text>
          )}
          {nutritionText ? (
            <Text className='dish-detail__nutrition'>营养：{nutritionText}</Text>
          ) : null}
          {recipe.tips ? (
            <View className='dish-detail__tip'>
              <MiniIcon name='spark' size='sm' tone='pine' />
              <Text>{recipe.tips}</Text>
            </View>
          ) : null}
        </View>
      )}

      {recipe && recipe.steps.length > 0 && (
        <View id='method' className='dish-detail__card'>
          <Text className='dish-detail__section-title'>做法步骤</Text>
          {recipe.steps.map((step, index) => (
            <RecipeStep
              key={step.step}
              step={step}
              isLast={index === recipe.steps.length - 1}
            />
          ))}
        </View>
      )}

      <View id='reviews' className='dish-detail__card'>
        <View className='dish-detail__section-head'>
          <Text className='dish-detail__section-title dish-detail__section-title--inline'>
            食客评价
          </Text>
          {comments && comments.length > 0 ? (
            <Text className='dish-detail__section-more'>{comments.length} 条</Text>
          ) : null}
        </View>
        {comments === null ? (
          <Text className='dish-detail__muted'>评价加载中…</Text>
        ) : comments.length === 0 ? (
          <Text className='dish-detail__muted'>还没有评价，完成预约后来分享吧</Text>
        ) : (
          comments.map((c) => {
            const imgs = (c.images || []).map(toResourceUrlOrEmpty).filter(Boolean)
            const nick = c.userNickname || '厨房朋友'
            return (
              <View key={c.id} className='dish-detail__cmt'>
                <View className='dish-detail__cmt-top'>
                  <View
                    className='dish-detail__cmt-avatar'
                    style={{ background: avatarTone(nick) }}
                  >
                    <Text>{avatarLetter(nick)}</Text>
                  </View>
                  <Text className='dish-detail__cmt-name'>{nick}</Text>
                  <View className='dish-detail__cmt-stars'>
                    <StarRating value={c.rating} size='sm' readonly />
                  </View>
                </View>
                <Text className='dish-detail__cmt-txt'>{c.content || '（只打了分）'}</Text>
                {imgs.length > 0 && (
                  <View className='dish-detail__comment-imgs'>
                    {imgs.map((src) => (
                      <Image
                        key={src}
                        className='dish-detail__comment-img'
                        src={src}
                        mode='aspectFill'
                        lazyLoad
                        onClick={() => previewImages(imgs, src)}
                      />
                    ))}
                  </View>
                )}
                <Text className='dish-detail__cmt-time'>
                  {String(c.createTime || '').slice(0, 10)}
                </Text>
              </View>
            )
          })
        )}
      </View>

      <View className='dish-detail__footer'>
        {isLoggedIn && (!soldOut || selectedIds.has(dish.id)) && (
          <DishToggle dish={dish} selected={selectedIds.has(dish.id)} onToggle={toggleDish} showLabel />
        )}
        <Button
          className={`dish-detail__cta${soldOut ? ' dish-detail__cta--disabled' : ''}`}
          disabled={soldOut}
          onClick={() => void handleReserve()}
        >
          {soldOut ? '今日已约满' : selectedIds.has(dish.id) ? '查看预约单' : '选好去预约'}
        </Button>
      </View>
    </View>
  )
}
