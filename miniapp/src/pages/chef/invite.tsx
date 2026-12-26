import {Button, Text, View} from '@tarojs/components'
import Taro, {useDidShow} from '@tarojs/taro'
import {useState} from 'react'
import {fetchInvite, type InviteVo, rotateInvite} from '@/api/kitchen'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import {useChefWorkbench} from '@/hooks/useChefWorkbench'
import './chef.scss'

export default function ChefInvitePage() {
  useChefWorkbench()
  const [invite, setInvite] = useState<InviteVo | null>(null)
  const [rotating, setRotating] = useState(false)

  useDidShow(() => {
    void fetchInvite()
      .then(setInvite)
      .catch(() => Taro.showToast({ title: '请先创建厨房', icon: 'none' }))
  })

  return (
    <View className='chef-page'>
      <View className='chef-page__svc-switch'>
        <ServiceSwitcher compact activeKey='chef' />
      </View>
      <View className='chef-page__hero'>
        <Text className='chef-page__title'>邀请食客</Text>
        <Text className='chef-page__sub'>分享邀请码，确认申请后对方就能看菜单。</Text>
      </View>
      <View className='chef-page__card chef-page__ticket'>
        <Text className='chef-page__label' style={{ textAlign: 'center' }}>
          当前邀请码
        </Text>
        <Text className='chef-page__code'>{invite?.code || '——'}</Text>
        <Button
          className='ck-btn-primary chef-page__btn'
          disabled={!invite?.code || rotating}
          onClick={() => {
            if (!invite?.code) return
            void Taro.setClipboardData({ data: invite.code })
          }}
        >
          复制邀请码
        </Button>
        <Button
          className='chef-page__btn-ghost'
          disabled={!invite?.joinPath || rotating}
          onClick={() => {
            if (!invite?.joinPath) return
            void Taro.setClipboardData({ data: invite.joinPath })
          }}
        >
          复制邀请链接
        </Button>
        <Button
          className='chef-page__btn-ghost'
          disabled={!invite || rotating}
          loading={rotating}
          onClick={async () => {
            const {confirm} = await Taro.showModal({
              title: '更换邀请码？',
              content: '旧码将立即失效，请把新码发给还没加入的食客。',
              confirmText: '确认换码'
            })
            if (!confirm) return
            setRotating(true)
            try {
              setInvite(await rotateInvite())
              Taro.showToast({ title: '已换新码', icon: 'success' })
            } catch {
              Taro.showToast({ title: '换码失败，请重试', icon: 'none' })
            } finally {
              setRotating(false)
            }
          }}
        >
          作废并换码
        </Button>
      </View>
    </View>
  )
}
