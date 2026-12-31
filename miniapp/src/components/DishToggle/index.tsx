import { Text, View } from '@tarojs/components'
import type { Dish } from '@/types'
import MiniIcon from '@/components/MiniIcon'
import './DishToggle.scss'

interface DishToggleProps {
  dish: Dish
  selected?: boolean
  onToggle?: (dish: Dish) => void
  showLabel?: boolean
}

export default function DishToggle({ dish, selected, onToggle, showLabel }: DishToggleProps) {
  if (!onToggle) return null
  if (!selected && dish.stockType === 'LIMITED' && (dish.stock ?? 0) <= 0) {
    return showLabel ? <Text>今日已约满</Text> : null
  }
  return (
    <View
      className={`dish-toggle${selected ? ' dish-toggle--selected' : ''}${showLabel ? ' dish-toggle--wide' : ''}`}
      ariaRole="button"
      ariaLabel={`${selected ? '取消选择' : '选择'}${dish.name}`}
      hoverClass="dish-toggle--pressed"
      hoverStopPropagation
      onClick={(event) => {
        event.stopPropagation()
        onToggle(dish)
      }}
    >
      <MiniIcon name={selected ? 'check' : 'plus'} tone={selected ? 'white' : 'pine'} size="sm" />
      {showLabel && <Text>{selected ? '已选中' : '选这道'}</Text>}
    </View>
  )
}
