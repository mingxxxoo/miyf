import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Card,
  Col,
  DatePicker,
  Empty,
  message,
  Row,
  Segmented,
  Select,
  Space,
  Statistic,
  Typography
} from '@/ui/controls'
import ReactECharts from '@/ui/MChart'
import { healthApi, type HealthSubject, type HealthTrend } from '@/modules/health/api'
import { PageHeader } from '@/ui'
import { dayKey } from '@/ui/Overview'
import dayjs, { type Dayjs } from 'dayjs'

const METRICS = [
  { value: 'WEIGHT', label: '体重' },
  { value: 'HEART_RATE', label: '心率' },
  { value: 'BMI', label: 'BMI' },
  { value: 'BODY_FAT', label: '体脂' },
  { value: 'STEPS', label: '步数' },
  { value: 'SLEEP_MINUTES', label: '睡眠(分)' },
  { value: 'STRESS', label: '压力' },
  { value: 'BLOOD_PRESSURE_SYS', label: '收缩压' },
  { value: 'BLOOD_PRESSURE_DIA', label: '舒张压' },
  { value: 'BLOOD_GLUCOSE', label: '血糖' }
]

/**
 * 健康指标趋势图。
 */
export default function HealthTrendsPage() {
  const [subjects, setSubjects] = useState<HealthSubject[]>([])
  const [subjectId, setSubjectId] = useState<string | undefined>()
  const [metricCode, setMetricCode] = useState('WEIGHT')
  const [loading, setLoading] = useState(false)
  const [trend, setTrend] = useState<HealthTrend | null>(null)
  const [period, setPeriod] = useState(7)
  const [custom, setCustom] = useState<[Dayjs, Dayjs]>()
  const days = custom ? custom[1].diff(custom[0], 'day') + 1 : period
  const end = custom?.[1].format('YYYY-MM-DD') ?? dayKey()
  const [previous, setPrevious] = useState<HealthTrend | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const list = await healthApi.listSubjects()
        setSubjects(list)
        if (list.length && !subjectId) {
          setSubjectId(list[0].id)
        }
      } catch (err) {
        message.error(err instanceof Error ? err.message : '加载主体失败')
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const request = useRef(0)
  const fetchTrend = useCallback(async () => {
    const id = ++request.current
    if (!subjectId || !metricCode) {
      setTrend(null)
      return
    }
    setLoading(true)
    try {
      const date = (offset: number) => dayjs(end).subtract(offset, 'day').format('YYYY-MM-DD')
      const range = (offset: number) =>
        healthApi.trend({
          subjectId,
          metricCode,
          limit: 365,
          from: date(offset + days - 1) + 'T00:00:00+08:00',
          to: date(offset) + 'T23:59:59.999+08:00'
        })
      const [current, prior] = await Promise.all([range(0), range(days)])
      if (id !== request.current) return
      setTrend(current)
      setPrevious(prior)
    } catch (err) {
      if (id !== request.current) return
      setPrevious(null)
      setTrend(null)
      message.error(err instanceof Error ? err.message : '加载趋势失败')
    } finally {
      if (id === request.current) setLoading(false)
    }
  }, [subjectId, metricCode, days, end])

  useEffect(() => {
    void fetchTrend()
    return () => {
      request.current += 1
    }
  }, [fetchTrend])

  const chartOption = useMemo(() => {
    const points = trend?.points ?? []
    // 两期采样时刻通常不同，平移上期时间轴并保留每个实测值。
    const series = (source: HealthTrend | null, shift: number) =>
      (source?.points ?? []).flatMap((p) =>
        p.measuredTime ? [[Date.parse(p.measuredTime) + shift * 86400000, p.value ?? null]] : []
      )
    const metricLabel = METRICS.find((m) => m.value === metricCode)?.label || metricCode
    return {
      tooltip: { trigger: 'axis' },
      legend: { top: 0 },
      grid: { left: 48, right: 24, top: 40, bottom: 48 },
      xAxis: {
        type: 'time'
      },
      yAxis: {
        type: 'value',
        name: trend?.unit || '',
        scale: true
      },
      series: [
        {
          name: '上期' + metricLabel,
          type: 'line',
          smooth: true,
          showSymbol: false,
          lineStyle: { type: 'dashed' },
          color: '#b6c6d3',
          data: series(previous, days)
        },
        {
          name: metricLabel,
          type: 'line',
          smooth: true,
          showSymbol: points.length < 40,
          data: series(trend, 0),
          areaStyle: { opacity: 0.08 }
        }
      ]
    }
  }, [trend, metricCode, previous, days])

  return (
    <div className="ck-page">
      <PageHeader
        title="趋势分析"
        extra={
          <Segmented
            value={custom ? 0 : period}
            onChange={(value) => {
              setCustom(undefined)
              setPeriod(value)
            }}
            options={[7, 14, 30].map((value) => ({
              value,
              label: value + '天'
            }))}
          />
        }
      />
      <Typography.Paragraph type="secondary">按主体与指标查看时间序列，支持体重、心率等规范编码。</Typography.Paragraph>
      <Space style={{ marginBottom: 16 }} wrap>
        <DatePicker.RangePicker
          value={custom ?? null}
          onChange={(dates) =>
            setCustom(dates?.[0] && dates[1] ? [dates[0].startOf('day'), dates[1].startOf('day')] : undefined)
          }
        />
        <Select
          placeholder="主体"
          style={{ width: 200 }}
          value={subjectId}
          onChange={setSubjectId}
          options={subjects.map((s) => ({ value: s.id, label: s.displayName }))}
        />
        <Select style={{ width: 160 }} value={metricCode} onChange={setMetricCode} options={METRICS} />
      </Space>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}>
          <Card loading={loading}>
            <Statistic title="最新值" value={trend?.latest ?? '-'} suffix={trend?.unit} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card loading={loading}>
            <Statistic title="平均" value={trend?.avg ?? '-'} suffix={trend?.unit} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card loading={loading}>
            <Statistic title="最低" value={trend?.min ?? '-'} suffix={trend?.unit} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card loading={loading}>
            <Statistic title="最高" value={trend?.max ?? '-'} suffix={trend?.unit} />
          </Card>
        </Col>
      </Row>

      <Card title="趋势图" loading={loading}>
        {!trend?.points?.length && !previous?.points?.length ? (
          <Empty description="暂无采样点，请先在「采样」页录入或同步数据" />
        ) : (
          <ReactECharts option={chartOption} style={{ height: 360 }} notMerge />
        )}
      </Card>
    </div>
  )
}
