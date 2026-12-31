import { useCallback, useEffect, useState } from 'react'
import { Button, Card, message, Table } from '@/ui/controls'
import { useAuthStore } from '@/stores/authStore'
import { ApiOutlined, CalendarOutlined, DatabaseOutlined, HeartOutlined, ReloadOutlined } from '@ant-design/icons'
import { dailySeries, OverviewMetrics, TrendPanel } from '@/ui/Overview'
import { healthApi, type HealthOverview } from '@/modules/health/api'
import { PageHeader, StatusBadge } from '@/ui'
import { ENABLED_STATUS } from '@/constants/status'

/**
 * 健康模块概览。
 */
export default function HealthOverviewPage() {
  const permissions = useAuthStore((s) => s.permissions)
  const link = (path: string, ...codes: string[]) =>
    permissions.includes('*') || codes.some((code) => permissions.includes(code)) ? path : undefined
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<HealthOverview | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      setData(await healthApi.overview())
    } catch (err) {
      setData(null)
      message.error(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchData()
  }, [fetchData])

  return (
    <div className="ck-page overview-stack">
      <PageHeader
        title="健康概览"
        description={data && !data.enabled ? '健康模块未启用' : undefined}
        extra={<Button title="刷新" icon={<ReloadOutlined />} loading={loading} onClick={fetchData} />}
      />
      <OverviewMetrics
        items={[
          {
            label: '健康对象',
            icon: <HeartOutlined />,
            value: data?.subjectCount,
            path: link('/health/subjects', 'health:subject:list')
          },
          {
            label: '采样总数',
            icon: <DatabaseOutlined />,
            value: data?.sampleCount,
            path: link('/health/samples', 'health:sample:list')
          },
          {
            label: '今日采样',
            icon: <CalendarOutlined />,
            value: data ? dailySeries(data.dailySamples, 1)[0].count : undefined,
            history: dailySeries(data?.dailySamples ?? [], 7).map((p) => p.count),
            path: link('/health/trends', 'health:trend:view')
          },
          {
            label: '数据来源',
            icon: <ApiOutlined />,
            value: data?.providers.length,
            path: link('/health/providers', 'health:provider:list', 'health:sync:trigger')
          }
        ]}
      />
      {data && <TrendPanel title="采样趋势" data={data.dailySamples} />}
      <Card title="数据来源" loading={loading}>
        <Table
          rowKey="code"
          pagination={false}
          dataSource={data?.providers ?? []}
          columns={[
            { title: '编码', dataIndex: 'code', width: 140 },
            { title: '名称', dataIndex: 'displayName' },
            {
              title: '状态',
              dataIndex: 'enabled',
              width: 100,
              render: (v: boolean) => <StatusBadge code={v ? 'ENABLED' : 'DISABLED'} map={ENABLED_STATUS} />
            },
            {
              title: '远程拉取',
              dataIndex: 'supportsRemoteFetch',
              width: 100,
              render: (v: boolean) => (v ? '是' : '否')
            },
            {
              title: '指标',
              dataIndex: 'supportedMetrics',
              render: (v?: string[]) => (v?.length ? v.join(', ') : '-')
            }
          ]}
        />
      </Card>
    </div>
  )
}
