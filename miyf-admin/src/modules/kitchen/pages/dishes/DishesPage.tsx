import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Descriptions, Image, Input, message, Space, Tabs } from '@/ui/controls'
import { PlusOutlined } from '@ant-design/icons'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import KitchenSelect from '../KitchenSelect'
import ListFilters from '@/ui/ListFilters'
import PageTable from '@/components/PageTable'
import { confirmAction, DetailDrawer, EmptyState, PageHeader, PageToolbar, StatusBadge } from '@/ui'
import { dishApi, dishAuditApi, notifyError } from '@/api'
import type { Dish } from '@/types'
import { DISH_AUDIT_STATUS, DISH_STATUS } from '@/constants/status'

type StatusTab = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'DRAFT' | 'ALL'

export default function DishesPage() {
  const navigate = useNavigate()
  const permissions = useAuthStore((s) => s.permissions)
  const can = (action: string) => permissions.includes('*') || permissions.includes('kitchen:dish:' + action)
  const canShelf = (dish: Dish) =>
    dish.status === 'ON_SALE' ? can('unpublish') : can('publish') && dish.auditStatus === 'APPROVED'
  const [params, setParams] = useSearchParams()
  const dishId = params.get('dish')
  const [kitchenId, setKitchenId] = useState<string>()
  const [status, setStatus] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<Dish[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [keyword, setKeyword] = useState<string | undefined>()
  const requestedTab = params.get('auditStatus')
  const statusTab: StatusTab =
    requestedTab === 'ALL' || requestedTab === 'DRAFT' || requestedTab === 'APPROVED' || requestedTab === 'REJECTED'
      ? requestedTab
      : 'PENDING_REVIEW'
  const auditStatus = statusTab === 'ALL' ? undefined : statusTab
  const [revision, refresh] = useState(0)
  const [detail, setDetail] = useState<Dish | null>(null)
  const [actingId, setActingId] = useState<string | null>(null)
  const closeDetail = () => {
    setDetail(null)
    if (dishId) {
      const next = new URLSearchParams(params)
      next.delete('dish')
      setParams(next, { replace: true })
    }
  }

  useEffect(() => {
    let active = true
    if (dishId && /^\d+$/.test(dishId)) {
      dishApi
        .detail(dishId)
        .then((row) => {
          if (active) setDetail(row)
        })
        .catch((err) => {
          if (active) notifyError(err, '加载菜品详情失败')
        })
    }
    return () => {
      active = false
    }
  }, [dishId])

  const request = useRef(0)
  const fetchData = useCallback(async () => {
    const id = ++request.current
    setLoading(true)
    try {
      const res = await dishApi.page({
        page,
        pageSize,
        keyword,
        kitchenId,
        status,
        auditStatus
      })
      if (id !== request.current) return
      setData(res.records ?? [])
      setTotal(res.total ?? 0)
    } catch (err) {
      if (id !== request.current) return
      setData([])
      setTotal(0)
      notifyError(err, '加载菜品失败')
    } finally {
      if (id === request.current) setLoading(false)
    }
  }, [page, pageSize, keyword, status, kitchenId, auditStatus])

  useEffect(() => {
    void fetchData()
    return () => {
      request.current += 1
    }
  }, [fetchData, revision])

  const submitAudit = (record: Dish) => {
    confirmAction({
      title: '提交审核',
      content: `将「${record.name}」提交菜品审核？通过后才能上架。`,
      onOk: async () => {
        setActingId(record.id)
        try {
          await dishApi.submitAudit(record.id)
          message.success('已提交审核')
          refresh((v) => v + 1)
        } catch (err) {
          notifyError(err, '提交失败')
        } finally {
          setActingId(null)
        }
      }
    })
  }

  const review = (record: Dish, approve: boolean) => {
    let reason = ''
    confirmAction({
      title: (approve ? '通过审核 · ' : '驳回菜品 · ') + record.name,
      content: approve ? (
        '确认该菜品符合上架要求？'
      ) : (
        <Input.TextArea
          rows={3}
          placeholder="请填写驳回原因"
          onChange={(e) => {
            reason = e.target.value.trim()
          }}
        />
      ),
      onOk: async () => {
        if (!approve && !reason) {
          message.warning('请填写驳回原因')
          throw new Error('缺少驳回原因')
        }
        setActingId(record.id)
        try {
          const task = (await dishAuditApi.list()).find((t) => t.dishId === record.id)
          if (!task) message.warning('当前没有可处理的审核任务')
          else {
            if (approve) await dishAuditApi.approve(task.taskId)
            else await dishAuditApi.reject(task.taskId, reason)
            message.success(approve ? '审核已通过' : '已驳回')
          }
          if (detail?.id === record.id) closeDetail()
          refresh((v) => v + 1)
        } catch (error) {
          notifyError(error, '审核失败')
          throw error
        } finally {
          setActingId(null)
        }
      }
    })
  }

  const withdrawAudit = (record: Dish) => {
    confirmAction({
      title: '撤回审核',
      content: `撤回「${record.name}」的审核？菜品将回到草稿。`,
      onOk: async () => {
        setActingId(record.id)
        try {
          await dishApi.withdrawAudit(record.id)
          message.success('已撤回')
          if (detail?.id === record.id) closeDetail()
          refresh((v) => v + 1)
        } catch (err) {
          notifyError(err, '撤回失败')
        } finally {
          setActingId(null)
        }
      }
    })
  }

  const toggleShelf = (record: Dish) => {
    const isOnSale = record.status === 'ON_SALE'
    confirmAction({
      title: isOnSale ? '下架菜品' : '上架菜品',
      content: isOnSale
        ? `确定下架「${record.name}」吗？用户端将不再展示，审核状态不变，可随时再上架。`
        : `确定上架「${record.name}」吗？须已审核通过。`,
      onOk: async () => {
        setActingId(record.id)
        try {
          if (isOnSale) await dishApi.unpublish(record.id)
          else await dishApi.publish(record.id)
          message.success(isOnSale ? '已下架' : '已上架')
          refresh((v) => v + 1)
          if (detail?.id === record.id) {
            setDetail(isOnSale ? { ...record, status: 'OFF_SALE' } : { ...record, status: 'ON_SALE' })
          }
        } catch (err) {
          notifyError(err, '操作失败')
        } finally {
          setActingId(null)
        }
      }
    })
  }

  const removeDish = (record: Dish) => {
    if (record.status === 'ON_SALE') {
      message.warning('请先下架再删除')
      return
    }
    if (record.auditStatus === 'PENDING_REVIEW') {
      message.warning('审核中不可删除，请先撤回')
      return
    }
    if (record.status !== 'OFF_SALE' && record.status !== 'DRAFT') {
      message.warning('仅草稿或已下架菜品可删除')
      return
    }
    confirmAction({
      title: '删除菜品',
      content: `确定删除「${record.name}」？删除后不可恢复；有预约历史的菜品无法删除。`,
      danger: true,
      onOk: async () => {
        setActingId(record.id)
        try {
          await dishApi.remove(record.id)
          message.success('已删除')
          if (detail?.id === record.id) closeDetail()
          refresh((v) => v + 1)
        } catch (err) {
          notifyError(err, '删除失败')
        } finally {
          setActingId(null)
        }
      }
    })
  }

  return (
    <div className="ck-page">
      <PageHeader
        title="菜品管理"
        description="核对用户提交的菜品图片、分类和描述，审核通过后方可上架。"
        extra={
          can('create') && (
            <Button icon={<PlusOutlined />} onClick={() => navigate('/kitchen/dishes/create')}>
              新增菜品
            </Button>
          )
        }
      />

      <PageToolbar
        left={
          <Tabs
            activeKey={statusTab}
            onChange={(key) => {
              setParams(key === 'PENDING_REVIEW' ? {} : { auditStatus: key }, { replace: true })
              setStatus(undefined)
              setPage(1)
            }}
            items={[
              { key: 'PENDING_REVIEW', label: '待审核' },
              { key: 'APPROVED', label: '已通过' },
              { key: 'REJECTED', label: '已驳回' },
              { key: 'DRAFT', label: '待提交' },
              { key: 'ALL', label: '全部' }
            ]}
            size="small"
            tabBarStyle={{ marginBottom: 0 }}
          />
        }
      />

      <PageTable<Dish>
        excel={{
          title: '菜品审核',
          url: '/admin/dishes/export',
          filters: { keyword, kitchenId, status, auditStatus },
          headers: ['菜品名称', '厨房编号', '分类', '审核状态', '菜品描述', '驳回原因', '上架状态']
        }}
        toolbar={
          <>
            <ListFilters
              keyword={keyword}
              placeholder="搜索菜品名称"
              loading={loading}
              refresh={fetchData}
              onKeyword={(value) => {
                setKeyword(value || undefined)
                setPage(1)
              }}
              statuses={statusTab === 'ALL' || statusTab === 'APPROVED' ? DISH_STATUS : {}}
              status={status}
              onStatus={(value) => {
                setStatus(value)
                setPage(1)
              }}
              onReset={() => {
                setKeyword(undefined)
                setKitchenId(undefined)
                setStatus(undefined)
                setPage(1)
              }}
            >
              {(permissions.includes('*') || permissions.includes('kitchen:kitchen:list')) && (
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
          {
            title: '封面',
            dataIndex: 'coverImage',
            width: 72,
            render: (url?: string, r?: Dish) =>
              url || r?.coverUrl ? (
                <Image
                  src={url || r?.coverUrl}
                  width={48}
                  height={48}
                  style={{ objectFit: 'cover', borderRadius: 8 }}
                  alt={r?.name}
                />
              ) : (
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 8,
                    background: 'var(--ck-border)'
                  }}
                />
              )
          },
          {
            title: '菜品名称',
            dataIndex: 'name',
            render: (name: string, row) => (
              <Button type="link" style={{ padding: 0 }} onClick={() => setDetail(row)}>
                {name}
              </Button>
            )
          },
          { title: '厨房编号', dataIndex: 'kitchenId', render: (v) => v || '—' },
          { title: '分类', dataIndex: 'categoryName', render: (v?: string) => v || '—' },
          {
            title: '审核状态',
            dataIndex: 'auditStatus',
            render: (status?: string) => (status ? <StatusBadge code={status} map={DISH_AUDIT_STATUS} /> : '—')
          },
          {
            title: statusTab === 'REJECTED' ? '驳回原因' : '菜品描述',
            key: 'summary',
            width: 220,
            ellipsis: true,
            render: (_, row) =>
              statusTab === 'REJECTED' ? row.rejectReason || '—' : row.description || row.subtitle || '—'
          },
          ...(statusTab === 'APPROVED' || statusTab === 'ALL'
            ? [
                {
                  title: '上架状态',
                  dataIndex: 'status',
                  render: (value: string) => <StatusBadge code={value} map={DISH_STATUS} />
                }
              ]
            : []),
          {
            title: '操作',
            key: 'action',
            width: 300,
            render: (_, record) => (
              <Space wrap>
                {record.auditStatus === 'PENDING_REVIEW' && (
                  <Button type="link" onClick={() => setDetail(record)}>
                    查看详情
                  </Button>
                )}
                {can('update') && record.auditStatus !== 'PENDING_REVIEW' && (
                  <Button type="link" onClick={() => navigate(`/kitchen/dishes/${record.id}/edit`)}>
                    编辑
                  </Button>
                )}
                {can('audit') && (record.auditStatus === 'DRAFT' || record.auditStatus === 'REJECTED') && (
                  <Button type="link" loading={actingId === record.id} onClick={() => submitAudit(record)}>
                    提交审核
                  </Button>
                )}
                {can('audit') && record.auditStatus === 'PENDING_REVIEW' && (
                  <>
                    <Button type="primary" size="small" disabled={!!actingId} onClick={() => review(record, true)}>
                      通过
                    </Button>
                    <Button type="link" disabled={!!actingId} danger onClick={() => review(record, false)}>
                      驳回
                    </Button>
                  </>
                )}
                {canShelf(record) && (
                  <Button type="link" loading={actingId === record.id} onClick={() => toggleShelf(record)}>
                    {record.status === 'ON_SALE' ? '下架' : '上架'}
                  </Button>
                )}
                {can('delete') &&
                  (record.status === 'OFF_SALE' || record.status === 'DRAFT') &&
                  record.auditStatus !== 'PENDING_REVIEW' && (
                    <Button type="link" danger loading={actingId === record.id} onClick={() => removeDish(record)}>
                      删除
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
          showSizeChanger: true,
          onChange: (p, ps) => {
            setPage(p)
            setPageSize(ps)
          }
        }}
        locale={{
          emptyText: (
            <EmptyState
              description={
                statusTab === 'PENDING_REVIEW' && !keyword && !kitchenId && !status
                  ? '暂无待审核菜品'
                  : '暂无符合条件的菜品'
              }
            />
          )
        }}
      />

      <DetailDrawer
        title={detail?.name || '菜品详情'}
        open={!!detail}
        onClose={closeDetail}
        extra={
          detail ? (
            <Space wrap>
              {can('audit') && detail.auditStatus === 'PENDING_REVIEW' && (
                <>
                  <Button danger disabled={!!actingId} onClick={() => review(detail, false)}>
                    驳回
                  </Button>
                  <Button type="primary" disabled={!!actingId} onClick={() => review(detail, true)}>
                    通过审核
                  </Button>
                </>
              )}
              {can('update') && detail.auditStatus !== 'PENDING_REVIEW' && (
                <Button onClick={() => navigate(`/kitchen/dishes/${detail.id}/edit`)}>编辑</Button>
              )}
              {canShelf(detail) && (
                <Button type="primary" onClick={() => toggleShelf(detail)}>
                  {detail.status === 'ON_SALE' ? '下架' : '上架'}
                </Button>
              )}
              {can('delete') &&
                (detail.status === 'OFF_SALE' || detail.status === 'DRAFT') &&
                detail.auditStatus !== 'PENDING_REVIEW' && (
                  <Button danger onClick={() => removeDish(detail)}>
                    删除
                  </Button>
                )}
            </Space>
          ) : null
        }
      >
        {detail ? (
          <Descriptions column={1} size="small">
            <Descriptions.Item label="封面">
              {(detail.coverImage || detail.coverUrl) && (
                <Image src={detail.coverImage || detail.coverUrl} width={160} style={{ borderRadius: 12 }} />
              )}
            </Descriptions.Item>
            <Descriptions.Item label="审核状态">
              <StatusBadge code={detail.auditStatus ?? ''} map={DISH_AUDIT_STATUS} />
            </Descriptions.Item>
            <Descriptions.Item label="厨房编号">{detail.kitchenId || '—'}</Descriptions.Item>
            <Descriptions.Item label="分类">{detail.categoryName || '—'}</Descriptions.Item>
            {detail.rejectReason && <Descriptions.Item label="驳回原因">{detail.rejectReason}</Descriptions.Item>}
            <Descriptions.Item label="副标题">{detail.subtitle || '—'}</Descriptions.Item>
            <Descriptions.Item label="描述">{detail.description || '—'}</Descriptions.Item>
            {!!detail.images?.length && (
              <Descriptions.Item label="菜品图集">
                <Image.PreviewGroup>
                  <Space wrap>
                    {detail.images.map((image, index) => (
                      <Image
                        key={index}
                        src={typeof image === 'string' ? image : image.url}
                        width={96}
                        height={96}
                        style={{ objectFit: 'cover', borderRadius: 8 }}
                        alt={detail.name}
                      />
                    ))}
                  </Space>
                </Image.PreviewGroup>
              </Descriptions.Item>
            )}
            {can('audit') && detail.auditStatus === 'PENDING_REVIEW' && (
              <Descriptions.Item label="其他操作">
                <Button type="link" disabled={!!actingId} onClick={() => withdrawAudit(detail)}>
                  撤回审核并退回草稿
                </Button>
              </Descriptions.Item>
            )}
          </Descriptions>
        ) : null}
      </DetailDrawer>
    </div>
  )
}
