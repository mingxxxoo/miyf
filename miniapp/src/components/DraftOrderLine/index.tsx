import { Image, Text, View } from '@tarojs/components'
import MiniIcon from '@/components/MiniIcon'
import './DraftOrderLine.scss'

export interface DraftOrderLineProps {
  dishId: string
  dishName: string
  /** 后端菜品封面绝对 URL；无则占位图标 */
  coverUrl?: string
  subtitle?: string
  /** 浮层清单用更紧凑行高 */
  compact?: boolean
  onRemove: () => void
}

/** 预约草稿中的一道菜。 */
export default function DraftOrderLine({
  dishName,
  coverUrl,
  subtitle,
  compact = false,
  onRemove
}: DraftOrderLineProps) {
  return (
    <View className={`draft-order-line${compact ? ' draft-order-line--compact' : ''}`}>
      {coverUrl ? (
        <Image className="draft-order-line__cover" src={coverUrl} mode="aspectFill" lazyLoad />
      ) : (
        <View className="draft-order-line__cover draft-order-line__cover--empty">
          <MiniIcon name="dish" size="sm" tone="muted" />
        </View>
      )}
      <View className="draft-order-line__body">
        <Text className="draft-order-line__name">{dishName}</Text>
        {subtitle ? <Text className="draft-order-line__sub">{subtitle}</Text> : null}
      </View>
      <View
        className="draft-order-line__del ck-pressable"
        ariaRole="button"
        ariaLabel={`移除${dishName}`}
        onClick={(event) => {
          event.stopPropagation()
          onRemove()
        }}
      >
        <MiniIcon name="trash" tone="danger" size="sm" />
        <Text>移除</Text>
      </View>
    </View>
  )
}
