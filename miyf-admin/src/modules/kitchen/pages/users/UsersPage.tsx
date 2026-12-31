import { useCallback, useEffect, useRef, useState } from 'react'
import { Avatar, Button, message, Popconfirm, Space } from '@/ui/controls'
import { useNavigate } from 'react-router-dom'
import ListFilters from '@/ui/ListFilters'
import { toResourceUrl, userApi } from '@/api'
import PageTable from '@/components/PageTable'
import type { User } from '@/types'
import { EmptyState, PageHeader, StatusBadge } from '@/ui'
import { USER_STATUS } from '@/constants/status'
import { notifyError } from '@/api/errors'
import { usePermissionStore } from '@/stores/permissionStore'

export default function UsersPage() {
  const navigate = useNavigate()
  const canUpdate = usePermissionStore((s) => s.hasPermission('user:update'))
  const [loading, setLoading] = useState(false)
  const [actingId, setActingId] = useState<string | null>(null)
  const [data, setData] = useState<User[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<string | undefined>()
  const request = useRef(0)
  const [revision, refresh] = useState(0)

  const fetchData = useCallback(async () => {
    const id = ++request.current
    setLoading(true)
    try {
      const res = await userApi.page({
        page,
        pageSize,
        keyword: keyword || undefined,
        status: status || undefined
      })
      if (id !== request.current) return
      setData(res.records ?? [])
      setTotal(res.total ?? 0)
    } catch (err) {
      if (id !== request.current) return
      setData([])
      setTotal(0)
      notifyError(err, '暂时无法加载用户列表，请稍后重试')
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

  const toggleStatus = async (record: User) => {
    if (!canUpdate || actingId) return
    const next = record.status === 'DISABLED' ? 'ENABLED' : 'DISABLED'
    setActingId(record.id)
    try {
      await userApi.updateStatus(record.id, next)
      message.success(next === 'DISABLED' ? '已禁用登录' : '已恢复登录')
      refresh((v) => v + 1)
    } catch (err) {
      notifyError(err, '更新状态失败')
    } finally {
      setActingId(null)
    }
  }

  return (
    <div className="ck-page">
      <PageHeader title="用户管理" />
      <PageTable<User>
        excel={{
          title: '用户列表',
          url: '/admin/users/export',
          filters: { keyword: keyword || undefined, status },
          headers: ['昵称', '用户编号', '加入日期', '状态']
        }}
        toolbar={
          <>
            <ListFilters
              placeholder="搜索用户名、手机或微信号"
              keyword={keyword}
              status={status}
              statuses={{ ENABLED: USER_STATUS.ENABLED, DISABLED: USER_STATUS.DISABLED }}
              loading={loading}
              refresh={fetchData}
              onKeyword={(value) => {
                setKeyword(value)
                setPage(1)
              }}
              onStatus={(value) => {
                setStatus(value)
                setPage(1)
              }}
              onReset={() => {
                setKeyword('')
                setStatus(undefined)
                setPage(1)
              }}
            />
          </>
        }
        loading={loading}
        columns={[
          {
            title: '昵称',
            dataIndex: 'nickname',
            render: (_, r) => (
              <div className="catalog-identity">
                <Avatar size={36} src={toResourceUrl(r.avatarUrl)}>
                  {(r.nickname || r.username || '用').slice(0, 1)}
                </Avatar>
                <span>
                  {r.nickname || r.username || '—'}
                  {r.username && r.username !== r.nickname && <small>{r.username}</small>}
                </span>
              </div>
            )
          },
          { title: '用户编号', dataIndex: 'id', render: (id) => <code>{id}</code> },
          { title: '加入日期', dataIndex: 'createTime', render: (v?: string) => v?.slice(0, 10) || '—' },
          { title: '手机', dataIndex: 'phone', render: (v?: string) => v || '—' },
          { title: '微信号', dataIndex: 'wechatId', render: (v?: string) => v || '—' },
          {
            title: '状态',
            dataIndex: 'status',
            render: (code?: string) => <StatusBadge code={code || 'ENABLED'} map={USER_STATUS} />
          },
          {
            title: '操作',
            key: 'action',
            width: 200,
            render: (_, record) => {
              const disabled = record.status === 'DISABLED'
              return (
                <Space>
                  <Button type="link" onClick={() => navigate(`/kitchen/users/${record.id}`)}>
                    详情
                  </Button>
                  {canUpdate ? (
                    <Popconfirm
                      title={disabled ? '确认恢复该用户登录？' : '确认禁用该用户登录？'}
                      description={disabled ? '解禁后可再次微信登录' : '禁用后微信登录将被拒绝，已发令牌立即失效'}
                      onConfirm={() => void toggleStatus(record)}
                    >
                      <Button type="link" danger={!disabled} loading={actingId === record.id}>
                        {disabled ? '解禁' : '禁用登录'}
                      </Button>
                    </Popconfirm>
                  ) : null}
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
        locale={{ emptyText: <EmptyState description="还没有用户来访厨房哦" /> }}
      />
    </div>
  )
}
