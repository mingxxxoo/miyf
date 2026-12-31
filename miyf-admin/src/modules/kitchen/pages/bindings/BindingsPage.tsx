import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Descriptions, Drawer, message, Space } from '@/ui/controls'
import ListFilters from '@/ui/ListFilters'
import KitchenSelect from '../KitchenSelect'
import { usePermissionStore } from '@/stores/permissionStore'
import PageTable from '@/components/PageTable'
import { bindingApi, notifyError } from '@/api'
import { confirmAction, EmptyState, PageHeader, StatusBadge } from '@/ui'
import { BINDING_STATUS } from '@/constants/status'

type BindingRow = {
  appliedAt?: string
  decidedAt?: string
  unboundAt?: string
  removable: boolean
  id: string
  kitchenName: string
  dinerNickname: string
  status: string
  rejectReason?: string
}

export default function BindingsPage() {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<BindingRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [status, setStatus] = useState<string>()
  const [detail, setDetail] = useState<BindingRow>()
  const [kitchenId, setKitchenId] = useState<string>()
  const canFilter = usePermissionStore((s) => s.hasPermission('kitchen:kitchen:list'))
  const request = useRef(0)
  const [revision, refresh] = useState(0)
  const time = (value?: string) => (value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—')

  const fetchData = useCallback(async () => {
    const id = ++request.current
    setLoading(true)
    try {
      const res = await bindingApi.page({ page, pageSize, status, kitchenId })
      if (id !== request.current) return
      setData(res.records ?? [])
      setTotal(res.total ?? 0)
    } catch (err) {
      if (id !== request.current) return
      setData([])
      setTotal(0)
      notifyError(err, '加载绑定失败')
    } finally {
      if (id === request.current) setLoading(false)
    }
  }, [page, pageSize, status, kitchenId])

  useEffect(() => {
    void fetchData()
    return () => {
      request.current += 1
    }
  }, [fetchData, revision])

  return (
    <div className="ck-page">
      <PageHeader title="绑定关系" />
      <PageTable<BindingRow>
        excel={{
          title: '绑定关系',
          url: '/admin/bindings/export',
          filters: { status, kitchenId },
          headers: ['用户', '厨房', '申请时间', '状态']
        }}
        toolbar={
          <>
            <ListFilters
              statuses={BINDING_STATUS}
              status={status}
              loading={loading}
              refresh={fetchData}
              onStatus={(value) => {
                setStatus(value)
                setPage(1)
              }}
              onReset={() => {
                setKitchenId(undefined)
                setStatus(undefined)
                setPage(1)
              }}
            >
              {canFilter && (
                <KitchenSelect
                  value={kitchenId}
                  onChange={(value) => {
                    setKitchenId(value)
                    setPage(1)
                  }}
                />
              )}
            </ListFilters>
          </>
        }
        loading={loading}
        rowKey="id"
        columns={[
          { title: '用户', dataIndex: 'dinerNickname' },
          { title: '厨房', dataIndex: 'kitchenName' },
          { title: '申请时间', dataIndex: 'appliedAt', render: time },
          {
            title: '状态',
            dataIndex: 'status',
            render: (code: string) => <StatusBadge code={code} map={BINDING_STATUS} />
          },
          { title: '原因', dataIndex: 'rejectReason', render: (v?: string) => v || '—' },
          {
            title: '操作',
            render: (_, row) => (
              <Space>
                <Button type="link" onClick={() => setDetail(row)}>
                  查看详情
                </Button>
                {(row.status === 'BOUND' || row.status === 'PENDING') && (
                  <Button
                    disabled={!row.removable}
                    type="link"
                    danger
                    onClick={() =>
                      confirmAction({
                        title: '强制解除',
                        content: '确定解除该绑定吗？历史预约与评价会保留。',
                        onOk: async () => {
                          try {
                            await bindingApi.unbind(row.id)
                            message.success('已解除')
                            refresh((v) => v + 1)
                          } catch (err) {
                            notifyError(err, '操作失败')
                          }
                        }
                      })
                    }
                  >
                    解除
                  </Button>
                )}
              </Space>
            )
          }
        ]}
        dataSource={data}
        pagination={{
          current: page,
          pageSize,
          total,
          onChange: (p, ps) => {
            setPage(p)
            setPageSize(ps)
          }
        }}
        locale={{ emptyText: <EmptyState description="暂无绑定记录" /> }}
      />
      <Drawer title="绑定详情" width={520} open={!!detail} onClose={() => setDetail(undefined)}>
        {detail && (
          <Descriptions
            column={1}
            items={[
              { key: 'user', label: '用户', children: detail.dinerNickname },
              { key: 'kitchen', label: '厨房', children: detail.kitchenName },
              {
                key: 'status',
                label: '状态',
                children: <StatusBadge code={detail.status} map={BINDING_STATUS} />
              },
              { key: 'applied', label: '申请时间', children: time(detail.appliedAt) },
              { key: 'decided', label: '处理时间', children: time(detail.decidedAt) },
              { key: 'unbound', label: '解除时间', children: time(detail.unboundAt) },
              { key: 'reason', label: '拒绝原因', children: detail.rejectReason || '—' }
            ]}
          />
        )}
      </Drawer>
    </div>
  )
}
