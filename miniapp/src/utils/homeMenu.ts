import Taro from '@tarojs/taro'
import { CATEGORY_KEY } from '@/api/category'

// switchTab 不支持 URL 参数，首页显示后消费一次定位请求。
export function openHomeMenu() {
  Taro.setStorageSync(CATEGORY_KEY, 'all')
  Taro.switchTab({
    url: '/pages/index/index',
    fail: () => Taro.removeStorageSync(CATEGORY_KEY)
  })
}
