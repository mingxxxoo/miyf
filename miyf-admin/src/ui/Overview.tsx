import { type ReactNode, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, Segmented } from './controls'
import MChart from './MChart'
import { usePreferences } from '@/stores/preferences'

export type Daily = { day: string; count: number }

/** 运营日以北京时间为准，避免浏览器所在时区改变日期边界。 */
export function dayKey(offset = 0) {
  return new Date(Date.now() + 8 * 3600000 - offset * 86400000).toISOString().slice(0, 10)
}

export function dailySeries(data: Daily[], days: number, offset = 0) {
  const values = new Map(data.map((d) => [d.day, Number(d.count)]))
  return Array.from({ length: days }, (_, i) => {
    const day = dayKey(days - 1 - i + offset)
    return { date: day.slice(5), count: values.get(day) ?? 0 }
  })
}

type Metric = { label: string; value?: number; icon: ReactNode; path?: string; history?: number[] }

export function OverviewMetrics({ items }: { items: Metric[] }) {
  const go = useNavigate()
  return (
    <section className="overview-metrics">
      {items.map((item) => {
        const values = item.history ?? []
        const prior = values[values.length - 2]
        const change = prior && item.value != null ? ((item.value - prior) * 100) / prior : undefined
        const min = Math.min(...values)
        const spread = Math.max(...values) - min || 1
        return (
          <button
            type="button"
            key={item.label}
            disabled={!item.path}
            className="overview-metric"
            onClick={() => item.path && go(item.path)}
          >
            <span>
              <i>{item.icon}</i>
              {item.label}
            </span>
            <strong>{item.value?.toLocaleString('zh-CN') ?? '—'}</strong>
            <small>
              较昨日{' '}
              {change == null ? (
                '暂无数据'
              ) : (
                <b style={{ color: change < 0 ? '#dc7249' : 'var(--ck-primary)' }}>
                  {change < 0 ? '↓' : '↑'} {Math.abs(change).toFixed(1)}%
                </b>
              )}
            </small>
            {values.length > 1 && (
              <svg viewBox="0 0 100 42" preserveAspectRatio="none" aria-hidden="true">
                <polyline
                  points={values
                    .map((v, i) => [(100 * i) / (values.length - 1), 38 - ((v - min) / spread) * 34].join(','))
                    .join(' ')}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        )
      })}
    </section>
  )
}

export function TrendPanel({
  title,
  data = [],
  current,
  previous,
  onDays,
  days
}: {
  title: string
  data?: Daily[]
  current?: { date: string; count: number }[]
  previous?: { date: string; count: number }[]
  days?: number
  onDays?: (v: number) => void
}) {
  const [period, setPeriod] = useState(7)
  const size = days ?? period
  const now = current ?? dailySeries(data, size)
  const before = previous ?? dailySeries(data, size, size)
  const color = usePreferences((s) => s.settings.color)
  return (
    <Card
      title={title}
      extra={
        <Segmented
          value={size}
          onChange={onDays ?? setPeriod}
          options={[7, 14, 30].map((value) => ({ label: value + '天', value }))}
        />
      }
    >
      <MChart
        style={{ height: 282 }}
        option={{
          tooltip: { trigger: 'axis' },
          legend: { left: 0, icon: 'circle', itemWidth: 9, itemHeight: 9, textStyle: { color: 'inherit' } },
          grid: { left: 8, right: 14, top: 50, bottom: 5, containLabel: true },
          xAxis: {
            type: 'category',
            boundaryGap: false,
            data: now.map((d) => d.date),
            axisTick: { show: false }
          },
          yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { type: 'dashed', opacity: 0.28 } } },
          series: [now, before].map((points, i) => ({
            type: 'line',
            smooth: 0.35,
            showSymbol: false,
            name: i ? '上期' : '本期',
            data: points.map((d) => d.count),
            color: i ? '#b6c6d3' : color,
            lineStyle: { width: i ? 2 : 3, type: i ? 'dashed' : 'solid' },
            areaStyle: i ? undefined : { opacity: 0.08 }
          }))
        }}
      />
    </Card>
  )
}
