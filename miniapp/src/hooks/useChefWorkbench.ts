import Taro, { useDidShow } from '@tarojs/taro'
import { useUserStore } from '@/stores/userStore'

/**
 * 厨师工作台守卫：须具备厨师身份，且 activeRole 为 CHEF。
 * 旧页面或分享链接不能替用户切换身份。
 */
export function useChefWorkbench() {
  const user = useUserStore((s) => s.user)
  const refreshProfile = useUserStore((s) => s.refreshProfile)

  useDidShow(() => {
    void (async () => {
      const profile = (await refreshProfile()) || user
      if (!profile?.chef || profile.activeRole !== 'CHEF') {
        Taro.showToast({ title: '请在“我的”切换为厨师', icon: 'none' })
        Taro.switchTab({ url: '/pages/user/index' })
      }
    })()
  })
}
