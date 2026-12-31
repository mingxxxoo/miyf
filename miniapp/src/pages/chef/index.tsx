import Taro, { useDidShow } from '@tarojs/taro'

// 兼容旧工作台链接，统一由首页按当前身份展示内容。
export default function ChefHomePage() {
  useDidShow(() => {
    Taro.switchTab({ url: '/pages/index/index' })
  })
  return null
}
