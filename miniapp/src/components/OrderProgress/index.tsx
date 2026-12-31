import { Text, View } from '@tarojs/components'
import MiniIcon, { type MiniIconName } from '@/components/MiniIcon'
import './OrderProgress.scss'

const STEPS: { status: string; label: string; icon: MiniIconName }[] = [
  { status: 'PENDING', label: '待确认', icon: 'clock' },
  { status: 'CONFIRMED', label: '已确认', icon: 'order' },
  { status: 'PREPARING', label: '备餐中', icon: 'pot' },
  { status: 'READY', label: '待取餐', icon: 'bowl' },
  { status: 'COMPLETED', label: '已完成', icon: 'check' }
]

/** 厨师与食客使用同一条进度线，取消和未知状态不推断进度。 */
export default function OrderProgress({ status }: { status: string }) {
  const current = STEPS.findIndex((step) => step.status === status)
  if (current < 0) return null
  return (
    <View className="order-progress">
      {STEPS.map((step, index) => (
        <View
          key={step.status}
          className={`order-progress__step ${index === current ? 'is-current' : index < current ? 'is-past' : ''}`}
        >
          <View className="order-progress__dot">
            <MiniIcon
              name={index < current ? 'check' : step.icon}
              size="sm"
              tone={index === current ? 'white' : index < current ? 'pine' : 'bare'}
            />
          </View>
          <Text>{step.label}</Text>
        </View>
      ))}
    </View>
  )
}
