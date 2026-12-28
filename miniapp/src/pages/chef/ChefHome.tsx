import {Image, Text, View} from '@tarojs/components'
import Taro from '@tarojs/taro'
import {useMemo, useState} from 'react'
import {fetchChefWorkbenchSummary, fetchMyKitchen} from '@/api/kitchen'
import ChefWorkbenchHero from '@/components/ChefWorkbenchHero'
import MiniIcon from '@/components/MiniIcon'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import {useChefPageLoad} from '@/hooks/useChefPageLoad'
import {useUserStore} from '@/stores/userStore'
import {toAbsoluteResourceUrl} from '@/utils/resourceUrl'
import {prefetchChefWxSubscribeConfig, requestChefOrderSubscribe} from '@/utils/wxSubscribe'
import './chef.scss'

// 工作台专用双色图标，避免改变其他页面的通用图标。
const TOOL_ICONS = {
  order: '<rect x="4" y="5" width="16" height="16" rx="3"/><rect x="9" y="2" width="6" height="5" rx="2" fill="#ffc477"/><path d="m8 14 3 3 5-6"/>',
  pot: '<path d="M4 10h16v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="#ffc477"/><path d="M2 12h2m16 0h2M3 8l17-2M10 6V4h4v2"/>',
  bowl: '<path d="M3 16a9 9 0 0 1 18 0z" fill="#a7dfc4"/><path d="M2 19h20M12 7V4m-2 0h4M7 13l2-2"/>',
  people: '<circle cx="9" cy="8" r="4" fill="#a7dfc4"/><path d="M2 20a7 6 0 0 1 14 0M16 11l2 2 4-5"/>',
  recipe: '<path d="M3 9h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM5 6h14M8 3h8"/><path d="M10 13h4" stroke="#d68739"/>',
  basket: '<path d="m3 10 2 10h14l2-10z" fill="#ffe2ab"/><path d="M2 10h20M6 10l4-7m8 7-4-7M10 14v2m4-2v2"/>',
  cookbook: '<path d="M4 19V6a3 3 0 0 1 3-3h12v14H7a2 2 0 0 0 0 4h12M17 17v4"/><path d="M9 3v8l3-2 3 2V3z" fill="#a7dfc4"/>',
  category: '<rect x="3" y="3" width="7" height="7" rx="2"/><circle cx="17.5" cy="6.5" r="3.5" fill="#ffc477"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  ticket: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 7 9 7 9-7" fill="#a7dfc4"/>',
  kitchen: '<path d="M6 15a5 5 0 0 1 1-10 6 6 0 0 1 10 0 5 5 0 0 1 1 10v6H6z"/><path d="M6 17h12v4H6z" fill="#a7dfc4"/>',
  trend: '<path d="M3 3v17h18M8 15v-4m5 4V6" /><path d="M18 15V9" stroke="#d68739" stroke-width="3"/>'
}

const MENUS: {
  label: string
  url: string
  icon: keyof typeof TOOL_ICONS
  tone: 'pine' | 'clay'
  badgeKey?: 'pending' | 'apply'
}[] = [
  { label: '处理预约', url: '/pages/chef/orders', icon: 'order', tone: 'pine', badgeKey: 'pending' },
  { label: '做菜任务', url: '/pages/cook/pool', icon: 'pot', tone: 'clay' },
  { label: '菜品管理', url: '/pages/chef/dishes', icon: 'bowl', tone: 'pine' },
  { label: '食客申请', url: '/pages/chef/bindings', icon: 'people', tone: 'pine', badgeKey: 'apply' },
  { label: '菜品库', url: '/pages/dish/library', icon: 'recipe', tone: 'pine' },
  { label: '原料库', url: '/pages/chef/ingredients', icon: 'basket', tone: 'pine' },
  { label: '菜谱管理', url: '/pages/chef/recipes', icon: 'cookbook', tone: 'pine' },
  { label: '菜品分类', url: '/pages/chef/categories', icon: 'category', tone: 'pine' },
  { label: '邀请食客', url: '/pages/chef/invite', icon: 'ticket', tone: 'pine' },
  { label: '厨房资料', url: '/pages/chef/kitchen', icon: 'kitchen', tone: 'pine' },
  { label: '厨房周报', url: '/pages/chef/stats', icon: 'trend', tone: 'pine' }
]

const tools = MENUS.map((menu) => {
  const stroke = menu.tone === 'clay' ? '#963f20' : '#175442'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${TOOL_ICONS[menu.icon]}</svg>`
  return { ...menu, src: `data:image/svg+xml,${encodeURIComponent(svg)}` }
})

function greetByHour() {
  const h = new Date().getHours()
  if (h < 11) return '上午好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
}

export default function ChefHome() {
  const user = useUserStore((s) => s.user)
  const [kitchenName, setKitchenName] = useState('我的厨房')
  const [kitchenStatus, setKitchenStatus] = useState<string | undefined>()
  const [coverUrl, setCoverUrl] = useState<string | undefined>()
  const [pending, setPending] = useState(0)
  const [preparing, setPreparing] = useState(0)
  const [onSale, setOnSale] = useState(0)
  const [diners, setDiners] = useState(0)
  const [applyCount, setApplyCount] = useState(0)
  const [expanded, setExpanded] = useState(false)

  const badges = useMemo(
    () => ({ pending, apply: applyCount }),
    [pending, applyCount]
  )

  const load = async () => {
    const [summary, kitchen] = await Promise.all([
      fetchChefWorkbenchSummary(),
      fetchMyKitchen().catch(() => null)
    ])
    if (summary.kitchenName) setKitchenName(summary.kitchenName)
    setKitchenStatus(summary.kitchenStatus)
    setPending(summary.pendingOrders)
    setPreparing(summary.preparingOrders)
    setOnSale(summary.onSaleDishes)
    setDiners(summary.boundDiners)
    setApplyCount(summary.pendingBindings)
    const cover = kitchen?.coverUrl || toAbsoluteResourceUrl(kitchen?.coverImage)
    setCoverUrl(cover || undefined)
  }

  useChefPageLoad(async () => {
    void prefetchChefWxSubscribeConfig()
    await load().catch(() => {
      Taro.showToast({ title: '请先创建厨房', icon: 'none' })
    })
  })

  const go = (url: string, withSubscribe = false) => {
    const nav = () => Taro.navigateTo({ url })
    if (withSubscribe) {
      void requestChefOrderSubscribe().finally(nav)
    } else {
      nav()
    }
  }

  const statusText =
    kitchenStatus === 'OPEN' ? '营业中' : kitchenStatus === 'CLOSED' ? '暂停营业' : '我的厨房'

  const nick = user?.nickname || '厨师'

  return (
    <View className='chef-page'>
      <View className='chef-page__svc-switch'>
        <ServiceSwitcher compact activeKey='chef' />
      </View>

      <ChefWorkbenchHero
        greet={`${greetByHour()}，${nick}`}
        kitchenName={kitchenName}
        statusText={statusText}
        coverUrl={coverUrl}
        stats={[
          {
            value: pending,
            label: '待确认',
            onClick: () => go('/pages/chef/orders?status=PENDING', true)
          },
          {
            value: preparing,
            label: '备餐中',
            onClick: () => go('/pages/chef/orders?status=PREPARING', true)
          },
          {
            value: onSale,
            label: '在售',
            onClick: () => go('/pages/chef/dishes')
          },
          {
            value: diners,
            label: '食客',
            onClick: () => go('/pages/chef/bindings')
          }
        ]}
      />

      <View className='chef-page__sec-row'>
        <Text className='chef-page__sec-title'>快捷入口</Text>
        <View className='chef-page__sec-more ck-pressable' onClick={() => setExpanded(!expanded)}>
          <Text>{expanded ? '收起' : '更多工具'}</Text>
          <MiniIcon name='chevron' size='sm' tone='pine' className={expanded ? 'chef-page__up' : 'chef-page__down'} />
        </View>
      </View>
      <View className='chef-page__grid'>
        {(expanded ? tools : tools.slice(0, 4)).map((m) => {
          const badge = m.badgeKey && badges[m.badgeKey] > 0 ? badges[m.badgeKey] : 0
          return (
            <View
              key={m.label}
              className='chef-page__g8 ck-pressable'
              onClick={() => go(m.url, m.url.includes('/chef/orders'))}
            >
              <View className='chef-page__g8-ico'>
                <View className={`chef-page__symbol chef-page__symbol--${m.tone}`}>
                  <Image className='chef-page__glyph' mode='aspectFit' src={m.src} />
                </View>
                {badge > 0 && <Text className='chef-page__badge'>{badge > 99 ? '99+' : badge}</Text>}
              </View>
              <Text className='chef-page__g8-label'>{m.label}</Text>
            </View>
          )
        })}
      </View>

    </View>
  )
}
