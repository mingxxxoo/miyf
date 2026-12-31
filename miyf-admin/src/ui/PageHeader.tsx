import type { ReactNode } from 'react'
import { Space, Typography } from 'antd'

export type PageHeaderProps = {
  title: ReactNode
  description?: ReactNode
  /** @deprecated 使用 description */
  subtitle?: ReactNode
  extra?: ReactNode
}

/** 页面名称由标签栏展示，内容区只保留说明和操作。 */
export default function PageHeader({ title, description, subtitle, extra }: PageHeaderProps) {
  const desc = description ?? subtitle
  if (!desc && !extra) return null
  return (
    <div className="page-header" role="group" aria-label={typeof title === 'string' ? title : undefined}>
      {desc ? (
        <Typography.Text type="secondary" className="page-header-desc">
          {desc}
        </Typography.Text>
      ) : null}
      {extra ? (
        <div className="page-header-extra">
          <Space wrap>{extra}</Space>
        </div>
      ) : null}
    </div>
  )
}
