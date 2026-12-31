import { useRouter } from '@tarojs/taro'
import { useChefWorkbench } from '@/hooks/useChefWorkbench'
import ChefOrders from './ChefOrders'

export default function ChefOrdersPage() {
  useChefWorkbench()
  const { status } = useRouter().params
  return <ChefOrders status={status} />
}
