import { OrderItem } from './Service'

export class Portion {
  dishId: string
  quantity: number

  constructor(item: OrderItem) {
    this.dishId = item.dishId
    this.quantity = item.quantity
  }
}

export function two(value: number): string {
  return String(value).padStart(2, '0')
}

export function day(date: Date): string {
  return date.getFullYear() + '-' + two(date.getMonth() + 1) + '-' + two(date.getDate())
}

export function mealType(time: string): string {
  const hour = Number(time.slice(0, 2))
  if (hour >= 5 && hour < 10) return 'BREAKFAST'
  if (hour >= 10 && hour < 15) return 'LUNCH'
  if (hour >= 15 && hour < 21) return 'DINNER'
  return 'SNACK'
}

export function changePortions(items: OrderItem[], id: string, name: string, delta: number): OrderItem[] {
  const next = items.slice()
  const index = items.findIndex((item: OrderItem) => item.dishId === id)
  const count = (index < 0 ? 0 : items[index].quantity) + delta
  if (count <= 0) return items.filter((item: OrderItem) => item.dishId !== id)
  const updated: OrderItem = { dishId: id, dishName: name, quantity: count }
  if (index < 0) next.push(updated)
  else next[index] = updated
  return next
}

export const progress: string[] = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED']
export const labels: Record<string, string> = {
  'PENDING': '待确认', 'CONFIRMED': '已确认', 'PREPARING': '备餐中',
  'READY': '待取餐', 'COMPLETED': '已完成', 'CANCELLED': '已取消'
}
