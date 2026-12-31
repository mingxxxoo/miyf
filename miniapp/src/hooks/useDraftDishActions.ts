import { useMemo } from 'react'
import Taro from '@tarojs/taro'
import type { Dish } from '@/types'
import { useOrderStore } from '@/stores/orderStore'

/** 首页、菜单和详情共享同一份选菜状态。 */
export function useDraftDishActions() {
  const draft = useOrderStore((s) => s.draft)
  const setDraftItem = useOrderStore((s) => s.setDraftItem)
  const removeDraftItem = useOrderStore((s) => s.removeDraftItem)

  const selectedIds = useMemo(() => new Set(draft.items.map((item) => item.dishId)), [draft.items])

  const toggleDish = (dish: Dish) => {
    if (selectedIds.has(dish.id)) {
      removeDraftItem(dish.id)
      return
    }
    const soldOut = dish.stockType === 'LIMITED' && (dish.stock == null || dish.stock <= 0)
    if (soldOut) {
      Taro.showToast({ title: '今日已约满', icon: 'none' })
      return
    }
    setDraftItem({
      dishId: dish.id,
      dishName: dish.name,
      coverUrl: dish.coverUrl || undefined,
      quantity: 1
    })
  }

  return { selectedIds, toggleDish }
}
