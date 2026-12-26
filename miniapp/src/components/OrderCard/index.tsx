import {Text, View} from '@tarojs/components'
import Taro from '@tarojs/taro'
import type {Order} from '@/types'
import {isCommented} from '@/utils/commented'
import StatusBadge from '../StatusBadge'
import './OrderCard.scss'

interface OrderCardProps {
  order: Order
}

const FLOW_LABELS = ['待确认', '已确认', '备餐中', '待取餐']

function flowStep(status: string): number {
  if (status === 'PENDING') return 0
  if (status === 'CONFIRMED') return 1
  if (status === 'PREPARING') return 2
  if (status === 'READY' || status === 'COMPLETED') return 3
  return -1
}

function itemSummary(order: Order) {
  const items = order.items || []
  if (!items.length) return '预约菜品'
  return items.map(it => it.dishName).join(' · ')
}

export function mealChip(order: Order): string {
  const parts: string[] = []
  if (order.mealDate) parts.push(order.mealDate)
  if (order.mealTime) parts.push(order.mealTime)
  else if (order.mealType) {
    const map: Record<string, string> = {
      BREAKFAST: '早餐',
      LUNCH: '午餐',
      DINNER: '晚餐',
      SNACK: '加餐',
      OTHER: '其他'
    }
    parts.push(map[order.mealType] || order.mealType)
  }
  if (order.guestCount) parts.push(`${order.guestCount} 人`)
  return parts.join(' · ')
}

function formatTime(value?: string) {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 16)
}

export default function OrderCard({ order }: OrderCardProps) {
  const step = flowStep(order.status)
  const active =
    order.status !== 'COMPLETED' &&
    order.status !== 'CANCELLED' &&
    step >= 0
  const meal = mealChip(order)
  const reviewItem = order.status === 'COMPLETED'
    ? order.items?.find(item => !item.commented && !isCommented(order.id, item.dishId))
    : undefined
  const time = formatTime(order.createTime)

  const handleTap = () => {
    Taro.navigateTo({ url: `/pages/order/detail?id=${order.id}` })
  }

  return (
    <View className='order-card ck-pressable' onClick={handleTap}>
      <View className='order-card__header'>
        <View className='order-card__main'>
          <Text className='order-card__title'>{itemSummary(order)}</Text>
          <Text className='order-card__no'>单号 #{order.orderNo}</Text>
        </View>
        <StatusBadge status={order.status} />
      </View>

      {meal ? <Text className='order-card__meal'>{meal}</Text> : null}
      {order.note ? <Text className='order-card__note'>备注 · {order.note}</Text> : null}

      {active ? (
        <>
          <View className='order-card__mini-flow'>
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                className={`order-card__mf ${
                  i < step ? 'order-card__mf--done' : i === step ? 'order-card__mf--cur' : ''
                }`}
              />
            ))}
          </View>
          <View className='order-card__mini-labels'>
            {FLOW_LABELS.map((label, i) => (
              <Text
                key={label}
                className={`order-card__mf-label ${i === step ? 'order-card__mf-label--cur' : ''}`}
              >
                {label}
              </Text>
            ))}
          </View>
        </>
      ) : null}

      <View className='order-card__foot'>
        <Text className='order-card__time'>{time || '时间待定'}</Text>
        {order.status === 'COMPLETED' ? (
          <Text
            className='order-card__action'
            onClick={(e) => {
              e.stopPropagation?.()
              const first = reviewItem
              if (first?.dishId) {
                Taro.navigateTo({
                  url: `/pages/comment/create?orderId=${order.id}&dishId=${first.dishId}&dishName=${encodeURIComponent(first.dishName || '')}`
                })
              } else {
                Taro.navigateTo({ url: `/pages/order/detail?id=${order.id}` })
              }
            }}
          >
            {reviewItem ? '去评价' : '查看详情'}
          </Text>
        ) : null}
      </View>
    </View>
  )
}
