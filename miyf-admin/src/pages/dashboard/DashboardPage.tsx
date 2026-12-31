import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarOutlined, CoffeeOutlined, CommentOutlined, ReloadOutlined, TeamOutlined } from '@ant-design/icons'
import { Button, Card, Empty, message, Segmented, Space, Spin, Table, Typography } from '@/ui/controls'
import { ErrorState, PageHeader, StatusBadge } from '@/ui'
import { OverviewMetrics, TrendPanel } from '@/ui/Overview'
import MChart from '@/ui/MChart'
import { dashboardApi, notifyError, orderApi } from '@/api'
import type { DashboardStats, Order } from '@/types'
import { ORDER_STATUS } from '@/constants/status'
import { useAuthStore } from '@/stores/authStore'

/** 运营统计与最新预约分别按登录权限加载，期间切换丢弃过期响应。 */
export default function DashboardPage() {
  const go = useNavigate()
  const codes = useAuthStore((s) => s.permissions)
  const can = (code: string) => codes.includes('*') || codes.includes(code)
  const ordersAllowed = can('kitchen:order:list')
  const statsAllowed = can('iam:dashboard:view')
  const [stats, setStats] = useState<DashboardStats>()
  const [days, setDays] = useState(7)
  const [revision, setRevision] = useState(0)
  const [orders, setOrders] = useState<Order[]>([])
  const [pending, setPending] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>()
  const [acting, setActing] = useState('')
  const refresh = () => setRevision((v) => v + 1)
  useEffect(() => {
    let active = true
    setError(undefined)
    setLoading(statsAllowed)
    if (statsAllowed)
      dashboardApi
        .stats(days)
        .then((result) => {
          if (active) setStats(result)
        })
        .catch((err) => {
          if (active) setError(err)
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    else setStats(undefined)
    return () => {
      active = false
    }
  }, [days, revision, statsAllowed])
  useEffect(() => {
    let active = true
    setOrders([])
    if (ordersAllowed)
      orderApi
        .page({ page: 1, pageSize: 5, status: pending ? 'PENDING' : undefined })
        .then((result) => {
          if (active) setOrders(result.records)
        })
        .catch((err) => {
          if (active) notifyError(err, '加载预约失败')
        })
    return () => {
      active = false
    }
  }, [pending, revision, ordersAllowed])
  const confirm = async (order: Order) => {
    setActing(order.id)
    try {
      await orderApi.updateStatus(order.id, 'CONFIRMED')
      message.success('预约已确认')
      refresh()
    } catch (err) {
      notifyError(err, '确认失败')
    } finally {
      setActing('')
    }
  }
  const shortcuts = [
    ['预约管理', 'kitchen:order:list', 'orders'],
    ['菜品审核', 'kitchen:dish:audit', 'audits'],
    ['评价管理', 'kitchen:comment:list', 'comments'],
    ['用户管理', 'user:list', 'users']
  ].filter(([, code]) => can(code))
  const viewAll = (
    <Button type="link" onClick={() => go('/kitchen/orders' + (pending ? '?status=PENDING' : ''))}>
      查看全部 ›
    </Button>
  )
  return (
    <div className="ck-page overview-stack">
      <PageHeader
        title="运营概览"
        extra={
          <>
            <Typography.Text type="secondary">
              <CalendarOutlined />{' '}
              {new Date().toLocaleDateString('zh-CN', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                weekday: 'long',
                timeZone: 'Asia/Shanghai'
              })}
            </Typography.Text>
            <Button icon={<ReloadOutlined />} title="刷新" loading={loading} onClick={refresh} />
          </>
        }
      />
      {error ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : stats && statsAllowed ? (
        <>
          <OverviewMetrics
            items={[
              {
                label: '今日预约',
                value: stats.todayOrders,
                icon: <CalendarOutlined />,
                history: stats.reservationTrend.map((d) => d.count),
                path: ordersAllowed ? '/kitchen/orders' : undefined
              },
              {
                label: '用户总数',
                value: stats.totalUsers,
                icon: <TeamOutlined />,
                path: can('user:list') ? '/kitchen/users' : undefined
              },
              {
                label: '菜品总数',
                value: stats.totalDishes,
                icon: <CoffeeOutlined />,
                path: can('kitchen:dish:list') ? '/kitchen/dishes' : undefined
              },
              {
                label: '待处理评价',
                value: stats.pendingReviews,
                icon: <CommentOutlined />,
                path: can('kitchen:comment:list') ? '/kitchen/comments?status=PENDING' : undefined
              }
            ]}
          />
          <div className="overview-pair">
            <TrendPanel
              title="预约趋势"
              current={stats.reservationTrend}
              previous={stats.previousTrend}
              days={days}
              onDays={setDays}
            />
            <Card
              title="热门菜品"
              extra={
                can('kitchen:dish:list') && (
                  <Button type="link" onClick={() => go('/kitchen/dishes')}>
                    全部菜品 ›
                  </Button>
                )
              }
            >
              {stats.hotDishes.length ? (
                stats.hotDishes.map((dish, i) => (
                  <button
                    className="ranking"
                    key={dish.dishId}
                    disabled={!can('kitchen:dish:list')}
                    onClick={() => go('/kitchen/dishes?dish=' + dish.dishId)}
                  >
                    <b style={{ color: ['#cb8313', '#788b9e', '#bb7450'][i] }}>{i + 1}</b>
                    {dish.coverImage ? <img alt="" src={dish.coverImage} /> : <CoffeeOutlined />}
                    <span>
                      {dish.name}
                      <br />
                      <small>★ {dish.rating || '暂无评分'}</small>
                    </span>
                    <strong>
                      {dish.count} <small>次</small>
                      <em style={{ width: (100 * dish.count) / Math.max(1, stats.hotDishes[0].count) + '%' }} />
                    </strong>
                  </button>
                ))
              ) : (
                <Empty description="暂无预约菜品" />
              )}
            </Card>
          </div>
        </>
      ) : loading ? (
        <Spin />
      ) : null}
      {ordersAllowed && (
        <Card
          title={
            <Space wrap>
              最新预约
              <Segmented
                value={pending ? '待确认' : '全部'}
                options={['全部', '待确认']}
                onChange={(v) => setPending(v === '待确认')}
              />
            </Space>
          }
          extra={viewAll}
        >
          <Table<Order>
            rowKey="id"
            dataSource={orders}
            pagination={false}
            columns={[
              { title: '预约编号', dataIndex: 'orderNo' },
              { title: '预约用户', dataIndex: 'userNickname' },
              { title: '所属厨房', dataIndex: 'kitchenName', render: (v) => v || '—' },
              { title: '预约菜品', render: (_, r) => r.items.map((i) => i.dishName).join('、') },
              { title: '用餐时间', render: (_, r) => r.scheduledTime || '—' },
              { title: '状态', render: (_, r) => <StatusBadge code={r.status} map={ORDER_STATUS} /> },
              {
                title: '操作',
                render: (_, r) => (
                  <Space>
                    {r.status === 'PENDING' && can('kitchen:order:update') && (
                      <Button type="link" loading={acting === r.id} onClick={() => confirm(r)}>
                        确认预约
                      </Button>
                    )}
                    {can('kitchen:order:detail') && (
                      <Button type="link" onClick={() => go('/kitchen/orders/' + r.id)}>
                        详情
                      </Button>
                    )}
                  </Space>
                )
              }
            ]}
          />
        </Card>
      )}
      <div className="overview-pair">
        {statsAllowed && stats && (
          <Card title="用户活跃度">
            <MChart
              style={{ height: 190 }}
              option={{
                tooltip: { trigger: 'axis' },
                grid: { left: 40, right: 12, top: 12, bottom: 28 },
                yAxis: { type: 'value', minInterval: 1 },
                xAxis: { type: 'category', data: stats.userActivity.map((d) => d.date) },
                series: [
                  {
                    type: 'bar',
                    data: stats.userActivity.map((d) => d.activeUsers),
                    barMaxWidth: 28
                  }
                ]
              }}
            />
          </Card>
        )}
        {!!shortcuts.length && (
          <Card title="快捷入口">
            <Space wrap>
              {shortcuts.map(([name, , path]) => (
                <Button key={path} onClick={() => go('/kitchen/' + path)}>
                  {name}
                </Button>
              ))}
            </Space>
          </Card>
        )}
      </div>
    </div>
  )
}
