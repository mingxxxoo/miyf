import { Input, ScrollView, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import { useStableCallback } from '@/hooks/useStableCallback'
import AccountMenuItem from '@/components/AccountMenuItem'
import KitchenBindingCard from '@/components/KitchenBindingCard'
import MiniIcon from '@/components/MiniIcon'
import ProfileHero from '@/components/ProfileHero'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import ServiceTile from '@/components/ServiceTile'
import { activateOrSwitchRole, type BindingVo, fetchMyBinding, unbindBinding } from '@/api/kitchen'
import { PRODUCT_META, useProductStore } from '@/stores/productStore'
import { useOrderStore } from '@/stores/orderStore'
import { useUserStore } from '@/stores/userStore'
import { toAbsoluteResourceUrl } from '@/utils/resourceUrl'
import { openHomeMenu } from '@/utils/homeMenu'
import './index.scss'

const ACTIVE = new Set(['PENDING', 'CONFIRMED', 'PREPARING', 'READY'])

function bindingStatusText(binding: BindingVo | null): string {
  if (!binding) return '邀请码绑定一位厨师'
  if (binding.ownerSelf && binding.status === 'BOUND') return '本厨默认 · 邀请码加入'
  if (binding.status === 'BOUND') return '已绑定 · 邀请码加入'
  if (binding.status === 'PENDING') return '待确认 · 等待厨师通过'
  if (binding.status === 'REJECTED') return '未通过 · 可换码重试'
  return binding.status
}

export default function UserPage() {
  const { user, isLoggedIn, logout, requireLogin, refreshProfile, updateProfile, uploadAvatar } = useUserStore()
  const product = useProductStore((s) => s.product)
  const setProduct = useProductStore((s) => s.setProduct)
  const switchTo = useProductStore((s) => s.switchTo)
  const orders = useOrderStore((s) => s.orders)
  const draft = useOrderStore((s) => s.draft)
  const fetchOrders = useOrderStore((s) => s.fetchOrders)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [switchingRole, setSwitchingRole] = useState(false)
  const [binding, setBinding] = useState<BindingVo | null>(null)

  const refreshRoleData = (role?: string) => {
    if (role !== 'CHEF') void fetchOrders().catch(() => undefined)
    if (product === 'kitchen') {
      void fetchMyBinding()
        .then(setBinding)
        .catch(() => {
          Taro.showToast({ title: '厨房信息加载失败，请稍后重试', icon: 'none' })
        })
    } else {
      setBinding(null)
    }
  }

  useDidShow(() => {
    if (!isLoggedIn) {
      void requireLogin()
      return
    }
    Taro.setNavigationBarTitle({
      title: `我的 · ${PRODUCT_META[product].label}`
    })
    void refreshProfile()
    refreshRoleData(user?.activeRole)
  })

  const goOrders = useStableCallback((target: 'ACTIVE' | 'COMPLETED' | null = null) => {
    setProduct('kitchen')
    useOrderStore.setState({ historyTarget: target })
    Taro.switchTab({
      url: '/pages/order/index',
      fail: () => useOrderStore.setState({ historyTarget: null })
    })
  })

  const startEditName = () => {
    setNameDraft(user?.nickname || user?.username || '')
    setEditingName(true)
  }

  const saveName = async () => {
    if (saving) return
    const name = nameDraft.trim()
    if (!name) {
      Taro.showToast({ title: '昵称不能为空', icon: 'none' })
      return
    }
    setSaving(true)
    const updated = await updateProfile({ nickname: name })
    setSaving(false)
    if (updated) {
      setEditingName(false)
      Taro.showToast({ title: '已更新', icon: 'success' })
    }
  }

  const onChooseAvatar = async () => {
    try {
      const res = await Taro.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        sourceType: ['album', 'camera']
      })
      const path = res.tempFilePaths?.[0]
      if (!path) return
      const updated = await uploadAvatar(path)
      if (updated) {
        Taro.showToast({ title: '头像已更新', icon: 'success' })
      }
    } catch {
      // cancel
    }
  }

  const handleUnbind = async () => {
    if (!binding?.id) return
    const tip =
      binding.status === 'PENDING'
        ? `取消对「${binding.kitchenName || '厨房'}」的申请？`
        : `解除与「${binding.kitchenName || '厨房'}」的绑定？有进行中的预约时无法解除，历史预约与评价会保留。`
    const res = await Taro.showModal({ title: '确认', content: tip })
    if (!res.confirm) return
    await unbindBinding(binding.id)
    setBinding(null)
    Taro.showToast({ title: '已解除', icon: 'success' })
  }

  const handleLogout = async () => {
    const res = await Taro.showModal({
      title: '退出登录',
      content: '确定退出当前账号吗？'
    })
    if (!res.confirm) return
    logout()
  }

  const stats = useMemo(() => {
    const active = orders.filter((o) => ACTIVE.has(o.status)).length
    const done = orders.filter((o) => o.status === 'COMPLETED').length
    const draftN = draft.items.length
    return [
      { id: 'orders-active', value: active, label: '进行中', onClick: () => goOrders('ACTIVE') },
      { id: 'orders-done', value: done, label: '已完成', onClick: () => goOrders('COMPLETED') },
      {
        id: 'dishes-picked',
        value: draftN,
        label: '已选菜品',
        onClick: openHomeMenu
      }
    ]
  }, [orders, draft.items, goOrders])

  if (!isLoggedIn) {
    return (
      <View className="user-page">
        <Text className="user-page__hint">正在前往登录…</Text>
      </View>
    )
  }

  const meta = PRODUCT_META[product]
  const isChef = user?.activeRole === 'CHEF'
  const targetRole = isChef ? 'DINER' : 'CHEF'
  const targetName = isChef ? '食客' : '厨师'
  const switchLabel = user?.activeRole ? `切换为${targetName}` : '选择身份'

  const handleRoleSwitch = async () => {
    if (switchingRole) return
    if (!user?.activeRole) {
      Taro.navigateTo({ url: '/pages/role/select' })
      return
    }
    setSwitchingRole(true)
    try {
      // 首次开通会新增身份，已有身份可直接切换。
      if (!(isChef ? user.diner : user.chef)) {
        const { confirm } = await Taro.showModal({
          title: `开通${targetName}身份`,
          content: `开通后将切换为${targetName}，可随时在“我的”切回。`,
          confirmText: '确认开通'
        })
        if (!confirm) return
      }
      await activateOrSwitchRole(targetRole, user)
      const profile = await refreshProfile()
      if (profile?.activeRole !== targetRole) {
        Taro.showToast({ title: '身份尚未同步，请稍后重试', icon: 'none' })
        return
      }
      setBinding(null)
      refreshRoleData(targetRole)
      Taro.showToast({ title: `已切换为${targetName}`, icon: 'success' })
    } catch (err) {
      Taro.showToast({ title: err instanceof Error ? err.message : '身份切换失败，请重试', icon: 'none' })
    } finally {
      setSwitchingRole(false)
    }
  }

  const avatar = toAbsoluteResourceUrl(user?.avatarUrl)
  const canUnbind =
    binding &&
    (binding.status === 'BOUND' || binding.status === 'PENDING') &&
    !binding.ownerSelf &&
    binding.removable !== false
  const pageClass = product === 'health' ? 'user-page user-page--health' : 'user-page user-page--kitchen'

  const roleBadge = user?.activeRole === 'CHEF' ? '厨师' : user?.activeRole === 'DINER' ? '食客' : '未选身份'

  const kitchenSub =
    binding?.ownerSelf && binding.status === 'BOUND'
      ? `微信已登录 · ${binding.kitchenName || '本厨'}`
      : binding?.status === 'BOUND'
        ? `微信已登录 · ${binding.kitchenName || '厨房'}`
        : binding?.status === 'PENDING'
          ? `待确认 · ${binding.kitchenName || '厨房'}`
          : binding?.status === 'REJECTED'
            ? `未通过 · ${binding.kitchenName || '厨房'}`
            : product === 'health'
              ? `${meta.label} · 可切回厨房`
              : isChef
                ? '微信已登录 · 管理我的厨房'
                : '微信已登录 · 用邀请码加入厨房'

  const bindingAction = canUnbind
    ? binding?.status === 'PENDING'
      ? '取消'
      : '解绑'
    : binding?.status === 'BOUND'
      ? '查看'
      : '加入'

  const onBindingAction = () => {
    if (canUnbind) {
      void handleUnbind()
      return
    }
    Taro.navigateTo({ url: '/pages/join/index' })
  }

  const nameSlot = editingName ? (
    <View className="user-page__name-edit">
      <Input
        className="user-page__name-input"
        value={nameDraft}
        focus
        disabled={saving}
        confirmType="done"
        onConfirm={() => void saveName()}
        maxlength={32}
        onInput={(e) => setNameDraft(e.detail.value)}
      />
      <View className="user-page__name-actions">
        <Text
          className={`user-page__name-action user-page__name-action--primary${saving ? ' is-disabled' : ''}`}
          onClick={() => {
            if (!saving) void saveName()
          }}
        >
          {saving ? '保存中…' : '保存'}
        </Text>
        <Text className="user-page__name-action" onClick={() => !saving && setEditingName(false)}>
          取消
        </Text>
      </View>
    </View>
  ) : (
    <View
      className="profile-hero__name-row ck-pressable"
      ariaRole="button"
      ariaLabel="编辑昵称"
      onClick={startEditName}
    >
      <Text className="profile-hero__name">{user?.nickname || user?.username || '厨房朋友'}</Text>
      {product === 'kitchen' && <MiniIcon name="pencil" tone="white" size="sm" />}
      <Text className="profile-hero__role">{roleBadge}</Text>
    </View>
  )

  return (
    <ScrollView scrollY className={pageClass} enhanced showScrollbar={false}>
      <View className="user-page__toolbar">
        <ServiceSwitcher compact />
        <View
          className="user-page__role-switch ck-pressable"
          ariaRole="button"
          ariaLabel={switchLabel}
          onClick={() => void handleRoleSwitch()}
        >
          <MiniIcon name="switch" tone="pine" size="sm" />
          <Text>{switchingRole ? '切换中…' : switchLabel}</Text>
        </View>
      </View>

      <ProfileHero
        avatarUrl={avatar || undefined}
        avatarLetter={(user?.nickname || user?.username || '厨').slice(0, 1)}
        displayName={user?.nickname || user?.username || '厨房朋友'}
        roleBadge={roleBadge}
        subtitle={kitchenSub}
        tone={product === 'health' ? 'health' : 'kitchen'}
        stats={product === 'kitchen' && !isChef ? stats : undefined}
        nameSlot={nameSlot}
        onAvatarClick={() => void onChooseAvatar()}
      />

      {product === 'kitchen' && !isChef && (
        <>
          <View className="user-page__quick">
            <View className="user-page__shortcut ck-pressable" onClick={openHomeMenu}>
              <MiniIcon name="bowl" tone="pine" />
              <Text>厨房菜单</Text>
            </View>
            <View className="user-page__shortcut ck-pressable" onClick={() => goOrders()}>
              <MiniIcon name="calendar" tone="pine" />
              <Text>我的预约</Text>
            </View>
          </View>
          <KitchenBindingCard
            kitchenName={binding?.kitchenName || '尚未绑定厨房'}
            statusText={bindingStatusText(binding)}
            actionLabel={bindingAction}
            onAction={onBindingAction}
            onClick={() => Taro.navigateTo({ url: '/pages/join/index' })}
          />
        </>
      )}

      <View className="user-page__sec">
        <Text className="user-page__sec-title">服务入口</Text>
      </View>
      <View className="user-page__tiles">
        <ServiceTile
          variant="chef"
          icon="kitchen"
          title={PRODUCT_META.kitchen.label}
          desc={isChef ? '管理菜品、处理预约' : '点菜与预约'}
          onClick={() => switchTo('kitchen')}
        />
        <ServiceTile
          variant="health"
          icon="heart"
          title={PRODUCT_META.health.label}
          desc="评分、指标与数据源"
          onClick={() => switchTo('health')}
        />
      </View>

      <View className="user-page__sec">
        <Text className="user-page__sec-title">账户</Text>
      </View>
      <View className="user-page__list">
        {product === 'kitchen' && (
          <>
            <AccountMenuItem
              icon="pot"
              title="做菜任务"
              hint="领取任务 · 按步骤开做"
              iconBg="#E7F7F0"
              onClick={() => Taro.navigateTo({ url: '/pages/cook/pool' })}
            />
            <AccountMenuItem
              icon="cookbook"
              title="厨房菜品库"
              hint="共建菜品 · 选菜开做"
              iconBg="#E4EEF8"
              onClick={() => Taro.navigateTo({ url: '/pages/dish/library' })}
            />
          </>
        )}
        <AccountMenuItem
          icon="logout"
          title="退出登录"
          hint="清除本机登录态"
          danger
          onClick={() => void handleLogout()}
        />
      </View>

      <Text className="user-page__brand">开饭啦 · 家庭厨房预约</Text>
    </ScrollView>
  )
}
