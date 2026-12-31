import ReactECharts from 'echarts-for-react'
import { theme } from 'antd'
import { type ComponentProps, useLayoutEffect, useRef } from 'react'

/** 图表随后台主题更新，业务系列的显式配色优先。 */
export default function MChart({ option, ...props }: ComponentProps<typeof ReactECharts>) {
  const { token } = theme.useToken()
  const host = useRef<HTMLDivElement>(null)
  const chart = useRef<ReactECharts>(null)
  useLayoutEffect(() => {
    const container = host.current!
    // 折叠侧栏或首次挂载时，卡片宽度可能在 ECharts 初始化后才稳定。
    const observer = new ResizeObserver(() => {
      const instance = chart.current?.getEchartsInstance()
      if (container.clientWidth && instance && !instance.isDisposed()) instance.resize({ width: container.clientWidth })
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={host} style={{ width: '100%', minWidth: 0, overflow: 'hidden' }}>
      <ReactECharts
        ref={chart}
        autoResize={false}
        {...props}
        onChartReady={(instance) => {
          if (host.current) instance.resize({ width: host.current.clientWidth })
          props.onChartReady?.(instance)
        }}
        option={{
          color: [token.colorPrimary, token.colorSuccess, token.colorWarning],
          ...option,
          textStyle: { color: token.colorTextSecondary, fontSize: token.fontSize, ...option.textStyle },
          tooltip: {
            backgroundColor: token.colorBgElevated,
            borderColor: token.colorBorder,
            textStyle: { color: token.colorText },
            ...option.tooltip
          }
        }}
      />
    </div>
  )
}
