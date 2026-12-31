import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Drawer, Image, Input, message, Space, Tabs } from '@/ui/controls'
import { useSearchParams } from 'react-router-dom'
import OrderDetailPage from './OrderDetailPage'
import SearchForm from '@/components/SearchForm'
import KitchenSelect from '../KitchenSelect'
import { useAuthStore } from '@/stores/authStore'
import PageTable from '@/components/PageTable'
import { EmptyState, PageHeader, PageToolbar, StatusBadge } from '@/ui'
import { notifyError, orderApi } from '@/api'
import type { Order, OrderStatus } from '@/types'
import { ORDER_STATUS } from '@/constants/status'

type StatusTab = 'ALL' | OrderStatus

export default function OrdersPage() {
  const [detailId, setDetailId] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<Order[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [params, setParams] = useSearchParams()
  const status = params.get('status')
  const statusTab = status && Object.keys(ORDER_STATUS).includes(status) ? (status as StatusTab) : 'ALL'
  const [filters, setFilters] = useState<{ keyword?: string; kitchenId?: string }>({})
  const permissions = useAuthStore((s) => s.permissions)
  const can = (code: string) => permissions.includes('*') || permissions.includes(code)
  const [actingId, setActingId] = useState<string | null>(null)
  const requestId = useRef(0)
  const [revision, setRevision] = useState(0)

  const fetchData = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    try {
      const res = await orderApi.page({
        ...filters,
        page,
        pageSize,
        status: statusTab === 'ALL' ? undefined : statusTab
      })
      if (id !== requestId.current) return
      setData(res.records ?? [])
      setTotal(res.total ?? 0)
    } catch (err) {
      if (id !== requestId.current) return
      setData([])
      setTotal(0)
      notifyError(err, '加载预约失败')
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [page, pageSize, statusTab, filters])

  useEffect(() => {
    void fetchData()
    return () => {
      requestId.current += 1
    }
  }, [fetchData, revision])

  const quickConfirm = async (row: Order) => {
    setActingId(row.id)
    try {
      await orderApi.updateStatus(row.id, 'CONFIRMED')
      message.success(`已确认 ${row.orderNo}`)
      // 确认期间可能已切换分页或状态，按最新筛选条件刷新。
      setRevision((value) => value + 1)
    } catch (err) {
      notifyError(err, '确认失败')
    } finally {
      setActingId(null)
    }
  }

  return (
    <div className="ck-page catalog-list">
      <PageHeader title="预约管理" description="按状态处理共享厨房预约，待确认可一键确认" />

      <SearchForm
        loading={loading}
        fields={[
          { name: 'keyword', label: '关键词', element: <Input allowClear placeholder="预约单号 / 用户 / 菜品" /> },
          ...(can('kitchen:kitchen:list')
            ? [
                {
                  name: 'kitchenId',
                  label: '所属厨房',
                  element: <KitchenSelect />
                }
              ]
            : [])
        ]}
        onSearch={(values) => {
          setFilters({
            keyword: String(values.keyword ?? '').trim() || undefined,
            kitchenId: values.kitchenId as string
          })
          setPage(1)
        }}
      />
      <PageToolbar
        left={
          <Tabs
            activeKey={statusTab}
            onChange={(key) => {
              setParams(key === 'ALL' ? {} : { status: key }, { replace: true })
              setPage(1)
            }}
            size="small"
            tabBarStyle={{ marginBottom: 0 }}
            items={[
              { key: 'ALL', label: '全部' },
              ...Object.entries(ORDER_STATUS).map(([value, meta]) => ({
                key: value,
                label: meta.text
              }))
            ]}
          />
        }
      />

      <PageTable<Order>
        excel={{
          title: '预约列表',
          url: '/admin/orders/export',
          filters: { ...filters, status: statusTab === 'ALL' ? undefined : statusTab },
          headers: ['预约单号', '所属厨房', '用餐时间', '菜品', '状态', '创建时间']
        }}
        loading={loading}
        columns={[
          { title: '预约单号', dataIndex: 'orderNo' },
          { title: '所属厨房', dataIndex: 'kitchenName', render: (v) => v || '—' },
          {
            title: '用餐时间',
            dataIndex: 'scheduledTime',
            render: (v) => (v ? String(v).replace('T', ' ').slice(0, 16) : '—')
          },
          { title: '用户', dataIndex: 'userNickname', render: (v?: string) => v || '—' },
          {
            title: '菜品',
            key: 'items',
            render: (_, r) => (
              <Space>
                {r.items[0]?.coverUrl && (
                  <Image
                    width={36}
                    height={36}
                    style={{ objectFit: 'cover', borderRadius: 8 }}
                    src={r.items[0].coverUrl}
                  />
                )}
                {r.items.map((i) => i.dishName).join('、') || '—'}
              </Space>
            )
          },
          {
            title: '状态',
            dataIndex: 'status',
            render: (s: OrderStatus) => <StatusBadge code={s} map={ORDER_STATUS} />
          },
          {
            title: '备注',
            dataIndex: 'remark',
            ellipsis: true,
            render: (v?: string, r?: Order) => v || r?.note || '—'
          },
          {
            title: '创建时间',
            dataIndex: 'createTime',
            render: (v: string) =>
              String(v || '')
                .replace('T', ' ')
                .slice(0, 16)
          },
          {
            title: '操作',
            key: 'action',
            width: 200,
            render: (_, record) => (
              <Space>
                {record.status === 'PENDING' && can('kitchen:order:update') ? (
                  <Button type="link" loading={actingId === record.id} onClick={() => void quickConfirm(record)}>
                    快速确认
                  </Button>
                ) : null}
                <Button type="link" onClick={() => setDetailId(record.id)}>
                  详情
                </Button>
              </Space>
            )
          }
        ]}
        dataSource={data}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          onChange: (p, ps) => {
            setPage(p)
            setPageSize(ps)
          }
        }}
        locale={{
          emptyText: <EmptyState description="暂时没有预约单，厨房很安静" />
        }}
      />
      <Drawer width={680} open={!!detailId} onClose={() => setDetailId(undefined)}>
        {detailId && <OrderDetailPage key={detailId} orderId={detailId} onChanged={() => setRevision((v) => v + 1)} />}
      </Drawer>
    </div>
  )
}
