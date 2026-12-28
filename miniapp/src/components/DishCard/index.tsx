import {Image, Text, View} from '@tarojs/components'
import Taro from '@tarojs/taro'
import type {Dish} from '@/types'
import MiniIcon from '@/components/MiniIcon'
import DishToggle from '@/components/DishToggle'
import './DishCard.scss'

export type DishCardVariant = 'cover' | 'list' | 'grid'

interface DishCardProps {
  dish: Dish
  /** @deprecated 用 variant="grid" */
  compact?: boolean
  /** cover=大图叠加（菜品页）；list=图文列表（首页）；grid=双列 */
  variant?: DishCardVariant
  selected?: boolean
  onToggle?: (dish: Dish) => void
}

function stockLabel(dish: Dish): { text: string; hot?: boolean; soldOut?: boolean } | null {
  if (dish.stockType === 'LIMITED') {
    const n = dish.stock ?? 0
    if (n <= 0) return { text: '今日售罄', soldOut: true }
    if (n <= 2) return { text: '即将约满', hot: true }
  }
  return null
}

function metaLine(dish: Dish): string {
  const parts: string[] = []
  if (dish.subtitle) parts.push(dish.subtitle)
  else if (dish.description) parts.push(dish.description.slice(0, 18))
  else if (dish.tags?.length) parts.push(dish.tags.slice(0, 2).join(' · '))
  else if (dish.categoryName) parts.push(dish.categoryName)
  return parts.join(' · ')
}

export default function DishCard({
  dish,
  compact = false,
  variant,
  selected,
  onToggle
}: DishCardProps) {
  const mode: DishCardVariant = variant || (compact ? 'grid' : 'list')
  const stock = stockLabel(dish)
  const soldOut = Boolean(stock?.soldOut)

  const handleTap = () => {
    Taro.navigateTo({ url: `/pages/dish/detail?id=${dish.id}` })
  }

  const toggle = <DishToggle dish={dish} selected={selected} onToggle={onToggle} />

  if (mode === 'cover') {
    return (
      <View
        className={`dish-card dish-card--cover ${soldOut ? 'dish-card--soldout' : ''} ck-pressable`}
        onClick={handleTap}
      >
        <View className='dish-card__media'>
          {dish.coverUrl ? (
            <Image className='dish-card__media-img' src={dish.coverUrl} mode='aspectFill' lazyLoad />
          ) : (
            <View className='dish-card__media-empty'>
              <MiniIcon name='dish' size='lg' tone='muted' />
            </View>
          )}
          <View className='dish-card__fade' />
          <View className='dish-card__badges'>
            {dish.recommend && !soldOut ? <Text className='dish-card__tag'>推荐</Text> : null}
            {stock && <Text className={`dish-card__tag ${stock.hot || soldOut ? 'dish-card__tag--warn' : ''}`}>{stock.text}</Text>}
            {dish.prepMinutes != null ? (
              <Text className='dish-card__time'>约 {dish.prepMinutes} 分钟</Text>
            ) : (
              <View />
            )}
          </View>
          <View className='dish-card__info'>
            <View className='dish-card__copy'>
              <Text className='dish-card__cover-name'>{dish.name}</Text>
              {metaLine(dish) ? (
                <Text className='dish-card__cover-meta'>{metaLine(dish)}</Text>
              ) : null}
            </View>
            {toggle}
          </View>
        </View>
      </View>
    )
  }

  if (mode === 'grid') {
    const detail = dish.prepMinutes != null && dish.prepMinutes > 0
      ? `约${dish.prepMinutes}分钟`
      : dish.tags?.[0] || dish.categoryName
    return (
      <View className={`dish-card dish-card--grid ${soldOut ? 'dish-card--soldout' : ''} ${selected ? 'dish-card--selected' : ''}`}>
        <View className='dish-card__grid-cover ck-pressable' onClick={handleTap} ariaRole='button' ariaLabel={`查看${dish.name}详情`}>
          {dish.coverUrl ? (
            <Image
              className='dish-card__grid-img'
              src={dish.coverUrl}
              mode='aspectFill'
              lazyLoad
            />
          ) : (
            <MiniIcon name='dish' size='lg' tone='muted' className='dish-card__grid-emoji' />
          )}
          {stock && !soldOut ? (
            <Text
              className={`dish-card__stock-badge ${stock.hot ? 'dish-card__stock-badge--hot' : ''}`}
            >
              {stock.text}
            </Text>
          ) : null}
          {soldOut ? (
            <View className='dish-card__soldout-mask'>
              <Text className='dish-card__soldout-tag'>今日售罄</Text>
            </View>
          ) : null}
        </View>
        <View className='dish-card__grid-body'>
          <Text className='dish-card__grid-name' onClick={handleTap}>{dish.name}</Text>
          <View className='dish-card__grid-foot'>
            <View className='dish-card__grid-meta' onClick={handleTap}>
              {dish.rating != null && <Text className='dish-card__grid-rate'>★ {dish.rating}</Text>}
              {detail && <Text className='dish-card__grid-detail'>{detail}</Text>}
            </View>
            {toggle}
          </View>
        </View>
      </View>
    )
  }

  return (
    <View
      className={`dish-card dish-card--big ${soldOut ? 'dish-card--soldout' : ''} ck-pressable`}
      onClick={handleTap}
    >
      <View className='dish-card__big-cover'>
        {dish.coverUrl ? (
          <Image
            className='dish-card__big-img'
            src={dish.coverUrl}
            mode='aspectFill'
            lazyLoad
          />
        ) : (
          <MiniIcon name='dish' size='lg' tone='muted' className='dish-card__big-emoji' />
        )}
        {dish.recommend ? <Text className='dish-card__hot-tag'>热门</Text> : null}
        {soldOut ? (
          <View className='dish-card__soldout-mask'>
            <Text className='dish-card__soldout-tag'>今日售罄</Text>
          </View>
        ) : null}
      </View>
      <View className='dish-card__big-body'>
        <Text className='dish-card__big-name'>{dish.name}</Text>
        {dish.description ? (
          <Text className='dish-card__big-desc'>{dish.description}</Text>
        ) : null}
        <View className='dish-card__big-foot'>
          <View className='dish-card__big-info'>
            {dish.rating != null ? (
              <Text className='dish-card__big-star'>★{dish.rating}</Text>
            ) : null}
            {stock && !soldOut ? <Text>{stock.text}</Text> : null}
            {dish.prepMinutes != null ? <Text>约 {dish.prepMinutes} 分钟</Text> : null}
          </View>
          {toggle}
        </View>
      </View>
    </View>
  )
}
