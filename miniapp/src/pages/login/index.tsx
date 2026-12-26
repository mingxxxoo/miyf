import {Button, Text, View} from '@tarojs/components'
import {useDidShow} from '@tarojs/taro'
import {useUserStore} from '@/stores/userStore'
import './index.scss'

export default function LoginPage() {
  const { loading, bootstrapping, isLoggedIn, login, goHome } = useUserStore()

  useDidShow(() => {
    if (isLoggedIn) {
      goHome()
    }
  })

  if (bootstrapping) {
    return (
      <View className='login-page login-page--loading'>
        <Text className='login-page__loading-text'>正在恢复登录…</Text>
      </View>
    )
  }

  return (
    <View className='login-page'>
      <View className='login-page__brand'>
        <View className='login-page__logo'>
          <Text>m</Text>
        </View>
        <Text className='login-page__name'>欢迎来到 miyf</Text>
        <Text className='login-page__tagline'>
          预约家常菜，记录日常健康
        </Text>
      </View>

      <View className='login-page__foot'>
        <Button
          className='ck-btn-primary login-page__btn'
          loading={loading}
          disabled={loading || isLoggedIn}
          onClick={() => void login()}
        >
          {loading ? '登录中…' : '微信登录'}
        </Button>
        <Text className='login-page__hint'>登录后可在「我的」设置头像和昵称</Text>
      </View>
      <Text className='login-page__hint'>登录即表示同意用户协议与隐私政策</Text>
    </View>
  )
}
