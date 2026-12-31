import { Text, View } from '@tarojs/components'
import { useEffect, useState } from 'react'
import { fetchIngredients, type Ingredient } from '@/api/ingredient'
import IngredientIcon from '@/components/IngredientIcon'
import { useUserStore } from '@/stores/userStore'
import type { DishTemplateIngredient } from '@/types'
import './index.scss'

/** 仅在当前页面记录备料进度，不改变菜谱和任务状态。 */
export default function IngredientChecklist({
  items,
  kitchenId,
  ownRecipe
}: {
  items: DishTemplateIngredient[]
  kitchenId?: string
  ownRecipe?: boolean
}) {
  const [checked, setChecked] = useState<number[]>([])
  const [library, setLibrary] = useState<Map<string, Ingredient>>(new Map())
  const chef = useUserStore((s) => s.user?.chef)
  useEffect(() => {
    let active = true
    setLibrary(new Map())
    // 仅补充本厨房的同名原料提示，不修改快照。
    if (!chef || (!kitchenId && !ownRecipe)) return
    void fetchIngredients()
      .then((rows) => {
        if (active)
          setLibrary(
            new Map(
              rows
                .filter((row) => ownRecipe || row.kitchenId === kitchenId)
                .map((row) => [row.name.trim().toLowerCase(), row])
            )
          )
      })
      .catch(() => {
        /* 原料库不可用时仍能按快照备菜。 */
      })
    return () => {
      active = false
    }
  }, [chef, kitchenId, ownRecipe])
  const toggle = (index: number) => {
    setChecked((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]))
  }

  return (
    <View className="prep">
      <View className="prep__head">
        <Text>
          已备好 {checked.length} / {items.length}
        </Text>
        {checked.length > 0 ? <Text onClick={() => setChecked([])}>重置</Text> : <Text>轻点食材打勾</Text>}
      </View>
      <View className="prep__track">
        <View className="prep__fill" style={{ width: `${(checked.length / Math.max(items.length, 1)) * 100}%` }} />
      </View>
      {items.map((item, index) => {
        const done = checked.includes(index)
        const ingredient = library.get(item.name.trim().toLowerCase())
        const hint = !item.processing && ingredient?.processing
        return (
          <View key={index} className={done ? 'prep__row prep__row--done' : 'prep__row'} onClick={() => toggle(index)}>
            <Text className="prep__check">{done ? '✓' : ''}</Text>
            <IngredientIcon
              name={item.name}
              category={ingredient?.category}
              iconKey={item.iconKey || ingredient?.iconKey}
              size={24}
            />
            <View className="prep__copy">
              <Text className="prep__name">
                {item.name}
                {item.required === false ? '（可选）' : ''}
              </Text>
              {item.processing && <Text className="prep__note">{item.processing}</Text>}
              {hint && <Text className="prep__note">原料库建议 · {hint}</Text>}
              {item.substitute && <Text className="prep__note">可用 {item.substitute} 代替</Text>}
              {item.note && <Text className="prep__note">{item.note}</Text>}
            </View>
            <Text className="prep__amount">
              {item.amount ? [item.amount, item.unit].filter(Boolean).join(' ') : '适量'}
            </Text>
          </View>
        )
      })}
    </View>
  )
}
