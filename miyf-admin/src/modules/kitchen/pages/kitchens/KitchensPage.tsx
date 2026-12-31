import { useCallback, useEffect, useRef, useState } from 'react'
import { Avatar, Button, Descriptions, Drawer, message, Space } from '@/ui/controls'
import ListFilters from '@/ui/ListFilters'
import PageTable from '@/components/PageTable'
import { kitchenApi, notifyError } from '@/api'
import { EmptyState, PageHeader, StatusBadge } from '@/ui'
import { KITCHEN_STATUS } from '@/constants/status'

type KitchenRow = {
  ownerUserId: string
  coverImage?: string
  createTime?: string
  id: string
  name: string
  intro?: string
  status: string
}

export default function KitchensPage() {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<KitchenRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [keyword, setKeyword] = useState<string>()
  const [status, setStatus] = useState<string>()
  const [detail, setDetail] = useState<KitchenRow>()
  const request = useRef(0)
  const [revision, refresh] = useState(0)

  const fetchData = useCallback(async () => {
    const id = ++request.current
    setLoading(true)
    try {
      const res = await kitchenApi.page({ page, pageSize, keyword, status })
      if (id !== request.current) return
      setData(res.records ?? [])
      setTotal(res.total ?? 0)
    } catch (err) {
      if (id !== request.current) return
      setData([])
      setTotal(0)
      notifyError(err, '加载厨房失败')
    } finally {
      if (id === request.current) setLoading(false)
    }
  }, [page, pageSize, keyword, status])

  useEffect(() => {
    void fetchData()
    return () => {
      request.current += 1
    }
  }, [fetchData, revision])

  return (
    <div className="ck-page">
      <PageHeader title="厨房列表" />
      <PageTable<KitchenRow>
        excel={{
          title: '厨房列表',
          url: '/admin/kitchens/export',
          filters: { keyword, status },
          headers: ['厨房名称', '负责人编号', '简介', '状态', '创建时间']
        }}
        toolbar={
          <>
            <ListFilters
              placeholder="搜索厨房名称"
              keyword={keyword}
              status={status}
              statuses={KITCHEN_STATUS}
              loading={loading}
              refresh={fetchData}
              onKeyword={(value) => {
                setKeyword(value || undefined)
                setPage(1)
              }}
              onStatus={(value) => {
                setStatus(value)
                setPage(1)
              }}
              onReset={() => {
                setKeyword(undefined)
                setStatus(undefined)
                setPage(1)
              }}
            />
          </>
        }
        loading={loading}
        rowKey="id"
        columns={[
          {
            title: '厨房名称',
            dataIndex: 'name',
            render: (_, row) => (
              <div className="catalog-identity">
                <Avatar shape="square" size={38} src={row.coverImage}>
                  {row.name.slice(0, 1)}
                </Avatar>
                <span>
                  {row.name}
                  <small>编号 {row.id}</small>
                </span>
              </div>
            )
          },
          { title: '负责人编号', dataIndex: 'ownerUserId', render: (v) => v || '—' },
          { title: '简介', dataIndex: 'intro', width: 230, ellipsis: true, render: (v?: string) => v || '—' },
          {
            title: '创建时间',
            dataIndex: 'createTime',
            render: (v?: string) => v?.replace('T', ' ').slice(0, 16) || '—'
          },
          {
            title: '状态',
            dataIndex: 'status',
            render: (code: string) => <StatusBadge code={code} map={KITCHEN_STATUS} />
          },
          {
            title: '操作',
            render: (_, row) => (
              <Space wrap>
                <Button type="link" onClick={() => setDetail(row)}>
                  查看详情
                </Button>
                {row.status !== 'OPEN' && (
                  <Button
                    type="link"
                    onClick={async () => {
                      try {
                        await kitchenApi.updateStatus(row.id, 'OPEN')
                        message.success('已设为营业')
                        refresh((v) => v + 1)
                      } catch (err) {
                        notifyError(err, '操作失败')
                      }
                    }}
                  >
                    营业
                  </Button>
                )}
                {row.status !== 'CLOSED' && (
                  <Button
                    type="link"
                    onClick={async () => {
                      try {
                        await kitchenApi.updateStatus(row.id, 'CLOSED')
                        message.success('已停业')
                        refresh((v) => v + 1)
                      } catch (err) {
                        notifyError(err, '操作失败')
                      }
                    }}
                  >
                    停业
                  </Button>
                )}
                {row.status !== 'BANNED' && (
                  <Button
                    type="link"
                    danger
                    onClick={async () => {
                      try {
                        await kitchenApi.updateStatus(row.id, 'BANNED')
                        message.success('已封禁')
                        refresh((v) => v + 1)
                      } catch (err) {
                        notifyError(err, '操作失败')
                      }
                    }}
                  >
                    封禁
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
        locale={{ emptyText: <EmptyState description="还没有厨房" /> }}
      />
      <Drawer title="厨房详情" width={520} open={!!detail} onClose={() => setDetail(undefined)}>
        {detail && (
          <Descriptions
            column={1}
            items={[
              { key: 'name', label: '厨房名称', children: detail.name },
              { key: 'owner', label: '负责人编号', children: detail.ownerUserId || '—' },
              {
                key: 'status',
                label: '状态',
                children: <StatusBadge code={detail.status} map={KITCHEN_STATUS} />
              },
              {
                key: 'time',
                label: '创建时间',
                children: detail.createTime
                  ? new Date(detail.createTime).toLocaleString('zh-CN', { hour12: false })
                  : '—'
              },
              { key: 'intro', label: '简介', children: detail.intro || '—' }
            ]}
          />
        )}
      </Drawer>
    </div>
  )
}
