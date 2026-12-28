import {Image, ScrollView, Text, View} from '@tarojs/components'
import Taro, {useDidHide} from '@tarojs/taro'
import {useEffect, useMemo, useState} from 'react'
import {useOrderStore} from '@/stores/orderStore'
import MiniIcon, {type MiniIconName} from '@/components/MiniIcon'
import DraftOrderLine from '@/components/DraftOrderLine'
import {PRODUCT_META, type ProductCode, useProductStore} from '@/stores/productStore'
import './ServiceSwitcher.scss'

export type SwitchTarget = ProductCode | 'chef'

interface ServiceSwitcherProps {
  compact?: boolean
  navigate?: boolean
  className?: string
  /** 当前所在端：厨师页传 chef */
  activeKey?: SwitchTarget
}

function mealHint(scheduledTime: string, timeOfDay: string, guestCount: number) {
  const parts: string[] = []
  if (scheduledTime && timeOfDay) {
    const today = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
    const t = new Date()
    t.setDate(t.getDate() + 1)
    const tomorrowStr = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`
    const dayLabel =
      scheduledTime === todayStr ? '今天' : scheduledTime === tomorrowStr ? '明天' : scheduledTime
    const meal =
      timeOfDay.startsWith('11') || timeOfDay.startsWith('12') || timeOfDay.startsWith('13')
        ? '午餐'
        : timeOfDay.startsWith('17') || timeOfDay.startsWith('18') || timeOfDay.startsWith('19')
          ? '晚餐'
          : ''
    parts.push(meal ? `${dayLabel} ${timeOfDay} ${meal}` : `${dayLabel} ${timeOfDay}`)
  } else if (scheduledTime) {
    parts.push(scheduledTime)
  }
  if (parts.length && guestCount) parts.push(`${guestCount} 人`)
  return parts.join(' · ')
}

const options: ProductCode[] = ['kitchen', 'health']
const LABELS: Record<ProductCode, { label: string; desc: string; icon: MiniIconName }> = {
  kitchen: { label: PRODUCT_META.kitchen.label, desc: '点菜预约与厨房管理', icon: 'bowl' },
  health: { label: PRODUCT_META.health.label, desc: '查看健康指标', icon: 'heart' }
}

/** 预约单底部浮条 + 上展清单（贴底 sheet） */
export function DraftOrderBar({ className = '' }: { className?: string }) {
  const draft = useOrderStore((s) => s.draft)
  const removeDraftItem = useOrderStore((s) => s.removeDraftItem)
  const clearDraft = useOrderStore((s) => s.clearDraft)
  const [expanded, setExpanded] = useState(false)

  const draftCount = draft.items.length
  const thumbs = useMemo(() => draft.items.slice(0, 3), [draft.items])
  const hint = useMemo(() => {
    if (!draft.items.length) return ''
    return (
      mealHint(draft.scheduledTime, draft.scheduledTimeOfDay, draft.guestCount) ||
      '展开清单'
    )
  }, [draft])

  useEffect(() => {
    if (draftCount <= 0 && expanded) setExpanded(false)
  }, [draftCount, expanded])

  if (draftCount <= 0) return null

  const goOrder = (e?: { stopPropagation?: () => void }) => {
    e?.stopPropagation?.()
    setExpanded(false)
    Taro.switchTab({ url: '/pages/order/index' })
  }

  const onClear = (e?: { stopPropagation?: () => void }) => {
    e?.stopPropagation?.()
    Taro.showModal({
      title: '清空已选',
      content: '已选菜品、用餐安排和备注都会清除。',
      confirmText: '清空',
      confirmColor: '#b83e27',
      success: (res) => {
        if (!res.confirm) return
        clearDraft()
        setExpanded(false)
      }
    })
  }

  return (
    <View className={`draft-order-bar-wrap ${className}`.trim()}>
      {expanded ? (
        <View className='draft-order-bar__mask' onClick={() => setExpanded(false)} />
      ) : null}

      <View className='draft-order-sheet'>
        {expanded ? (
          <View className='draft-order-panel'>
            <View className='draft-order-panel__grab' />
            <View className='draft-order-panel__head'>
              <View className='draft-order-panel__head-left'>
                <Text className='draft-order-panel__title'>已选菜品</Text>
                <Text className='draft-order-panel__count'>{draft.items.length}</Text>
              </View>
              <View className='draft-order-panel__head-right'>
                <Text className='draft-order-panel__clear' onClick={onClear}>
                  清空
                </Text>
                <Text
                  className='draft-order-panel__close'
                  onClick={() => setExpanded(false)}
                >
                  收起
                </Text>
              </View>
            </View>
            <ScrollView scrollY className='draft-order-panel__list' enhanced showScrollbar={false}>
              {draft.items.map((item) => (
                <DraftOrderLine
                  key={item.dishId}
                  dishId={item.dishId}
                  dishName={item.dishName}
                  coverUrl={item.coverUrl}
                  compact
                  onRemove={() => removeDraftItem(item.dishId)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View
          className={`draft-order-bar${expanded ? ' draft-order-bar--open' : ''}`}
          onClick={() => setExpanded((v) => !v)}
        >
          <View className='draft-order-bar__thumbs'>
            {thumbs.map((item) =>
                item.coverUrl ? (
                  <Image
                    key={item.dishId}
                    className='draft-order-bar__thumb'
                    src={item.coverUrl}
                    mode='aspectFill'
                    lazyLoad
                  />
                ) : (
                  <View
                    key={item.dishId}
                    className='draft-order-bar__thumb draft-order-bar__thumb--empty'
                  >
                    <MiniIcon name='dish' size='sm' tone='muted' />
                  </View>
                )
            )}
          </View>
          <View className='draft-order-bar__txt'>
            <View className='draft-order-bar__title'>
              <Text>已选 {draftCount} 道菜</Text>
              <View className={`draft-order-bar__arrow ${expanded ? 'is-open' : ''}`} />
            </View>
            <Text className='draft-order-bar__sub'>
              {expanded ? '收起清单' : hint}
            </Text>
          </View>
          <Text className='draft-order-bar__go ck-pressable' onClick={goOrder}>
            去预约
          </Text>
        </View>
      </View>
    </View>
  )
}

export default function ServiceSwitcher({
  compact = false,
  navigate = true,
  className = '',
  activeKey
}: ServiceSwitcherProps) {
  const product = useProductStore((s) => s.product)
  const switchTo = useProductStore((s) => s.switchTo)
  const setProduct = useProductStore((s) => s.setProduct)
  const [open, setOpen] = useState(false)
  useDidHide(() => setOpen(false))

  const current = activeKey === 'chef' ? 'kitchen' : activeKey || product
  const currentMeta = LABELS[current]

  const onPick = (key: ProductCode) => {
    setOpen(false)
    if (key === current) return
    try {
      if (navigate) {
        switchTo(key)
      } else {
        setProduct(key)
      }
    } catch (err) {
      Taro.showToast({
        title: err instanceof Error ? err.message : '切换失败',
        icon: 'none'
      })
    }
  }

  return (
    <View
      className={`service-switcher ${compact ? 'service-switcher--compact' : ''} ${className}`.trim()}
    >
      <View
        className='service-switcher__trigger ck-pressable'
        ariaRole='button'
        ariaLabel={`切换服务，当前为${currentMeta.label}`}
        onClick={() => setOpen((v) => !v)}
      >
        <MiniIcon name={currentMeta.icon} tone={current === 'health' ? 'mint' : 'pine'} size='sm' />
        <Text className='service-switcher__current'>{currentMeta.label}</Text>
        <MiniIcon name='down' size='sm' tone='bare' className={`service-switcher__chevron ${open ? 'is-open' : ''}`} />
      </View>

      {open ? (
        <>
          <View className='service-switcher__mask' onClick={() => setOpen(false)} />
          <View className='service-switcher__menu'>
            {options.map((key) => {
              const opt = LABELS[key]
              const active = key === current
              return (
                <View
                  key={key}
                  className={`service-switcher__option ck-pressable ${
                    active ? 'service-switcher__option--active' : ''
                  }`}
                  onClick={() => onPick(key)}
                >
                  <MiniIcon name={opt.icon} tone={key === 'health' ? 'mint' : 'pine'} size='sm' />
                  <View className='service-switcher__copy'>
                    <Text className='service-switcher__option-label'>{opt.label}</Text>
                    <Text className='service-switcher__option-desc'>{opt.desc}</Text>
                  </View>
                  {active && <MiniIcon name='check' size='sm' tone='pine' />}
                </View>
              )
            })}
          </View>
        </>
      ) : null}
    </View>
  )
}
