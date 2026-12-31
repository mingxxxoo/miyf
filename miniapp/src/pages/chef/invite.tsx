import { Button, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useRef, useState } from 'react'
import Loading from '@/components/Loading'
import EmptyState from '@/components/EmptyState'
import { fetchInvite, type InviteVo, rotateInvite } from '@/api/kitchen'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import { useChefWorkbench } from '@/hooks/useChefWorkbench'
import './chef.scss'

export default function ChefInvitePage() {
  useChefWorkbench()
  const [invite, setInvite] = useState<InviteVo | null>(null)
  const [rotating, setRotating] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const request = useRef(0)
  const changing = useRef(false)

  const load = async () => {
    if (changing.current) return
    const current = ++request.current
    setLoading(true)
    setError('')
    try {
      const next = await fetchInvite()
      if (current === request.current) setInvite(next)
    } catch (err) {
      if (current !== request.current) return
      setInvite(null)
      setError(err instanceof Error && err.message.includes('创建厨房') ? '请先创建厨房' : '邀请码加载失败')
    } finally {
      if (current === request.current) setLoading(false)
    }
  }
  useDidShow(() => {
    void load()
  })

  if (loading) return <Loading />
  if (error === '请先创建厨房')
    return (
      <EmptyState
        title={error}
        actionText="创建厨房"
        onAction={() => void Taro.navigateTo({ url: '/pages/chef/kitchen' })}
      />
    )
  if (error) return <EmptyState title={error} actionText="重试" onAction={() => void load()} />

  return (
    <View className="chef-page">
      <View className="chef-page__svc-switch">
        <ServiceSwitcher compact activeKey="chef" />
      </View>
      <View className="chef-page__hero">
        <Text className="chef-page__title">邀请食客</Text>
        <Text className="chef-page__sub">分享邀请码，确认申请后对方就能看菜单。</Text>
      </View>
      <View className="chef-page__card chef-page__ticket">
        <Text className="chef-page__label" style={{ textAlign: 'center' }}>
          当前邀请码
        </Text>
        <Text className="chef-page__code">{invite?.code || '——'}</Text>
        <Button
          className="ck-btn-primary chef-page__btn"
          disabled={!invite?.code || rotating}
          onClick={() => {
            if (!invite?.code) return
            void Taro.setClipboardData({ data: invite.code })
          }}
        >
          复制邀请码
        </Button>
        <Button
          className="chef-page__btn-ghost"
          disabled={!invite?.joinPath || rotating}
          onClick={() => {
            if (!invite?.joinPath) return
            void Taro.setClipboardData({ data: invite.joinPath })
          }}
        >
          复制邀请链接
        </Button>
        <Button
          className="chef-page__btn-ghost"
          disabled={!invite || rotating}
          loading={rotating}
          onClick={async () => {
            if (changing.current) return
            changing.current = true
            setRotating(true)
            try {
              const { confirm } = await Taro.showModal({
                title: '更换邀请码？',
                content: '旧码将立即失效，请把新码发给还没加入的食客。',
                confirmText: '确认换码'
              })
              if (!confirm) return
              setInvite(await rotateInvite())
              Taro.showToast({ title: '已换新码', icon: 'success' })
            } catch {
              // 网络中断时服务端可能已经换码，重新读取后才能分享。
              setInvite(null)
              setError('换码结果未确认，请重新获取')
            } finally {
              changing.current = false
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
