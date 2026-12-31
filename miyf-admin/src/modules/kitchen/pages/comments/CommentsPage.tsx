import { useCallback, useEffect, useRef, useState } from 'react'

import { Button, message, Popconfirm, Select, Space, Tabs } from '@/ui/controls'

import { useSearchParams } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'

import PageTable from '@/components/PageTable'

import StarRating from '@/components/StarRating'

import { confirmDialog } from '@/components/ConfirmDialog'

import { commentApi } from '@/api'

import type { Comment } from '@/types'
import { EmptyState, PageHeader, StatusBadge } from '@/ui'
import { COMMENT_STATUS } from '@/constants/status'

export default function CommentsPage() {
  const [loading, setLoading] = useState(false)

  const [data, setData] = useState<Comment[]>([])

  const [total, setTotal] = useState(0)

  const [page, setPage] = useState(1)

  const [pageSize, setPageSize] = useState(8)

  const [params, setParams] = useSearchParams()
  const status = params.get('status') || undefined
  const permissions = useAuthStore((s) => s.permissions)
  const can = (action: string) => permissions.includes('*') || permissions.includes('kitchen:comment:' + action)
  const filter = (value?: string) => {
    setPage(1)
    setParams(value ? { status: value } : {})
  }
  const approve = async (id: string) => {
    try {
      await commentApi.approve(id)
      message.success('评价已公开并计入评分')
      await fetchData()
    } catch (error) {
      message.error(error instanceof Error ? error.message : '审核失败')
    }
  }

  const request = useRef(0)
  const fetchData = useCallback(async () => {
    const id = ++request.current

    setLoading(true)

    try {
      const res = await commentApi.page({ page, pageSize, status })
      if (id !== request.current) return

      setData(res.records ?? [])

      setTotal(res.total ?? 0)
    } catch (err) {
      if (id !== request.current) return

      setData([])

      setTotal(0)

      message.error(err instanceof Error ? err.message : '加载评论失败')
    } finally {
      if (id === request.current) setLoading(false)
    }
  }, [page, pageSize, status])

  useEffect(() => {
    void fetchData()
    return () => {
      request.current += 1
    }
  }, [fetchData])

  const toggleHide = (record: Comment) => {
    const hidden = record.status === 'HIDDEN' || record.hidden

    const action = hidden ? '恢复' : '隐藏'

    confirmDialog({
      title: `${action}评论`,

      content: `确定要${action}这条评论吗？评分会随之重算。`,

      onOk: async () => {
        try {
          if (hidden) await commentApi.restore(record.id)
          else await commentApi.hide(record.id)

          message.success(`已${action}`)

          void fetchData()
        } catch (err) {
          message.error(err instanceof Error ? err.message : '操作失败')
        }
      }
    })
  }

  const handleDelete = (record: Comment) => {
    confirmDialog({
      title: '删除评论',

      content: '删除后不可恢复，评分会重算。确定吗？',

      danger: true,

      onOk: async () => {
        try {
          await commentApi.remove(record.id)

          message.success('已删除')

          void fetchData()
        } catch (err) {
          message.error(err instanceof Error ? err.message : '删除失败')
        }
      }
    })
  }

  return (
    <div className="ck-page">
      <PageHeader title="评价管理" />
      <div className="list-toolbar">
        <Tabs
          activeKey={status === 'PENDING' ? 'PENDING' : status ? 'PROCESSED' : 'ALL'}
          onChange={(key) => filter(key === 'ALL' ? undefined : key)}
          items={[
            { key: 'ALL', label: '全部' },
            { key: 'PENDING', label: '待处理' },
            {
              key: 'PROCESSED',
              label: '已处理'
            }
          ]}
        />
        <Space wrap>
          <Select
            allowClear
            placeholder="公开状态"
            style={{ width: 150 }}
            value={status === 'HIDDEN' || status === 'NORMAL' ? status : undefined}
            onChange={filter}
            options={[
              { value: 'NORMAL', label: '显示中' },
              { value: 'HIDDEN', label: '已隐藏' }
            ]}
          />
          <Button onClick={() => filter()}>重置</Button>
        </Space>
      </div>

      <PageTable<Comment>
        excel={{
          title: '评价列表',
          url: '/admin/comments/export',
          filters: { status },
          headers: ['菜品', '评分', '状态', '时间']
        }}

        loading={loading}

        rowKey="id"

        columns={[
          { title: '用户', dataIndex: 'userNickname', render: (v?: string) => v || '厨房朋友' },

          { title: '菜品', dataIndex: 'dishName', render: (v?: string) => v || '—' },

          {
            title: '评分',

            dataIndex: 'rating',

            render: (v: number) => <StarRating value={v} disabled allowHalf={false} />
          },

          {
            title: '内容',

            dataIndex: 'content',

            ellipsis: true,

            render: (v?: string) => v || '（只打了分）'
          },

          {
            title: '状态',

            dataIndex: 'status',

            render: (s?: string, r?: Comment) => (
              <StatusBadge code={s ?? (r?.hidden ? 'HIDDEN' : 'NORMAL')} map={COMMENT_STATUS} />
            )
          },

          {
            title: '时间',

            dataIndex: 'createTime',

            render: (v: string) =>
              String(v || '')
                .replace('T', ' ')
                .slice(0, 16)
          },

          {
            title: '操作',

            key: 'action',

            render: (_, record) => {
              const hidden = record.status === 'HIDDEN' || record.hidden

              return (
                <Space>
                  {record.status === 'PENDING' && can('approve') && (
                    <Popconfirm title="通过后将公开评价并计入评分，确认通过？" onConfirm={() => approve(record.id)}>
                      <Button type="primary" size="small">
                        通过
                      </Button>
                    </Popconfirm>
                  )}
                  {can(hidden ? 'restore' : 'hide') && (
                    <Button type="link" onClick={() => toggleHide(record)}>
                      {hidden ? '恢复' : '隐藏'}
                    </Button>
                  )}

                  {can('delete') && (
                    <Button type="link" danger onClick={() => handleDelete(record)}>
                      删除
                    </Button>
                  )}
                </Space>
              )
            }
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

        locale={{ emptyText: <EmptyState description="暂无评论，等第一位食客打分吧" /> }}
      />
    </div>
  )
}
