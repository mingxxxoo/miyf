import {useCallback, useEffect, useState} from 'react'
import {Button, Descriptions, Drawer, message, Popconfirm, Space, Tag} from '@/ui/controls'
import PageTable from '@/components/PageTable'
import ListFilters from '@/ui/ListFilters'
import {usePermissionStore} from '@/stores/permissionStore'
import {notifyError} from '@/api/errors'
import {ENABLED_STATUS} from '@/constants/status'
import {useSubmitting} from '@/hooks/useSubmitting'
import {type SysJob, sysJobApi} from '@/modules/system/api'
import {EmptyState, PageHeader, StatusBadge} from '@/ui'

const results: Record<string, { text: string; color: string }> = {
  IDLE: { text: '未运行', color: 'default' },
  RUNNING: { text: '运行中', color: 'processing' },
  SUCCESS: { text: '成功', color: 'success' },
  FAILED: { text: '失败', color: 'error' }
}

function resultLabel(status?: string) {
  return status ? (results[status]?.text ?? status) : '—'
}

function jobTime(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}

/**
 * 定时任务：列表、启停、手动触发（按 code 显示执行中）。
 */
export default function SystemJobsPage() {
  const [loading, setLoading] = useState(false)
  const [jobs, setJobs] = useState<SysJob[]>([])
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<string>()
  const [detail, setDetail] = useState<SysJob>()
  const trigger = usePermissionStore((s) => s.hasPermission('sys:job:trigger'))
  const enable = usePermissionStore((s) => s.hasPermission('sys:job:enable'))
  const disable = usePermissionStore((s) => s.hasPermission('sys:job:disable'))
  const filtered = jobs.filter(
    (job) =>
      (!status || job.enabled === (status === 'ENABLED')) &&
      [job.code, job.name, job.cron].some((v) => v?.toLowerCase().includes(keyword.toLowerCase()))
  )
  const { submitting, run } = useSubmitting()
  const [activeCode, setActiveCode] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      setJobs(await sysJobApi.list())
    } catch (err) {
      setJobs([])
      notifyError(err, '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchData()
  }, [fetchData])

  const runAction = (code: string, action: 'trigger' | 'enable' | 'disable') =>
    run(async () => {
      setActiveCode(code)
      try {
        if (action === 'trigger') await sysJobApi.trigger(code)
        if (action === 'enable') await sysJobApi.enable(code)
        if (action === 'disable') await sysJobApi.disable(code)
        message.success(action === 'trigger' ? '已触发执行' : action === 'enable' ? '已启用' : '已停用')
        await fetchData()
      } catch (err) {
        notifyError(err, '操作失败')
      } finally {
        setActiveCode(null)
      }
    })

  return (
    <div className="ck-page">
      <PageHeader title="定时任务" />
      <PageTable<SysJob>
        excel={{
          title: '定时任务',
          filters: { keyword, status },
          headers: ['任务名称', '执行周期', '上次运行', '上次状态', '下次执行', '状态'],
          cells: (job) => [
            job.name,
            job.cron ?? '',
            jobTime(job.lastStartedTime),
            resultLabel(job.lastStatus),
            jobTime(job.nextRunTime),
            job.enabled ? '启用' : '停用'
          ]
        }}
        toolbar={
          <>
            <ListFilters
              keyword={keyword}
              onKeyword={setKeyword}
              placeholder="搜索任务名称、编码或执行周期"
              statuses={ENABLED_STATUS}
              status={status}
              onStatus={setStatus}
              loading={loading}
              onReset={() => {
                setKeyword('')
                setStatus(undefined)
              }}
              refresh={fetchData}
            />
          </>
        }
        rowKey="code"
        loading={loading}
        dataSource={filtered}
        locale={{ emptyText: <EmptyState description="暂无定时任务" /> }}
        scroll={{ x: 1020 }}
        columns={[
          {
            title: '任务名称',
            dataIndex: 'name',
            width: 175,
            sorter: (a, b) => a.name.localeCompare(b.name),
            render: (_, row) => (
              <span className="catalog-identity">
                <span>
                  {row.name}
                  <small>{row.code}</small>
                </span>
              </span>
            )
          },
          { title: '执行周期', dataIndex: 'cron', width: 150, render: (v?: string) => <code>{v || '—'}</code> },
          {
            title: '上次运行',
            dataIndex: 'lastStartedTime',
            sorter: (a, b) => (a.lastStartedTime ?? '').localeCompare(b.lastStartedTime ?? ''),
            width: 180,
            render: jobTime
          },
          {
            title: '上次状态',
            dataIndex: 'lastStatus',
            width: 110,
            render: (v?: string) => <Tag color={results[v ?? '']?.color}>{resultLabel(v)}</Tag>
          },
          {
            title: '状态',
            dataIndex: 'enabled',
            width: 90,
            render: (v: boolean) => <StatusBadge code={v ? 'ENABLED' : 'DISABLED'} map={ENABLED_STATUS} />
          },
          {
            title: '下次执行',
            dataIndex: 'nextRunTime',
            width: 180,
            render: jobTime
          },
          {
            title: '操作',
            width: 220,
            fixed: 'right',
            render: (_, row) => {
              const busy = submitting && activeCode === row.code
              return (
                <Space wrap>
                  <Button type="link" size="small" onClick={() => setDetail(row)}>
                    查看详情
                  </Button>
                  {trigger && (
                    <Popconfirm title="立即执行一次？" onConfirm={() => void runAction(row.code, 'trigger')}>
                      <Button type="link" size="small" loading={busy}>
                        {busy ? '执行中' : '触发'}
                      </Button>
                    </Popconfirm>
                  )}
                  {(row.enabled ? disable : enable) &&
                    (row.enabled ? (
                      <Popconfirm title="确认停用该任务？" onConfirm={() => void runAction(row.code, 'disable')}>
                        <Button type="link" size="small" disabled={busy}>
                          停用
                        </Button>
                      </Popconfirm>
                    ) : (
                      <Popconfirm title="确认启用该任务？" onConfirm={() => void runAction(row.code, 'enable')}>
                        <Button type="link" size="small" disabled={busy}>
                          启用
                        </Button>
                      </Popconfirm>
                    ))}
                </Space>
              )
            }
          }
        ]}
      />
      <Drawer title="任务详情" width={520} open={!!detail} onClose={() => setDetail(undefined)}>
        {detail && (
          <Descriptions
            column={1}
            items={[
              { key: 'name', label: '任务名称', children: detail.name },
              { key: 'code', label: '任务编码', children: detail.code },
              { key: 'description', label: '说明', children: detail.description || '—' },
              { key: 'cron', label: '执行周期', children: detail.cron || '—' },
              { key: 'start', label: '上次开始', children: jobTime(detail.lastStartedTime) },
              { key: 'end', label: '上次结束', children: jobTime(detail.lastFinishedTime) },
              { key: 'status', label: '上次状态', children: resultLabel(detail.lastStatus) },
              { key: 'next', label: '下次执行', children: jobTime(detail.nextRunTime) }
            ]}
          />
        )}
      </Drawer>
    </div>
  )
}
