import type { ComponentProps, ReactNode } from 'react'
import type { SysDictItem } from '@/modules/system/api'
import { usePermissionStore } from '@/stores/permissionStore'
import { MButton, Select, Tag } from './controls'
import PageHeader, { type PageHeaderProps } from './PageHeader'
import PageTable from '@/components/PageTable'

export function MPermissionButton({ permission, ...props }: ComponentProps<typeof MButton> & { permission: string }) {
  const allowed = usePermissionStore((s) => s.hasPermission(permission))
  return allowed ? <MButton {...props} /> : null
}

export function MDictSelect({
  items,
  ...props
}: Omit<ComponentProps<typeof Select<string>>, 'options'> & {
  items: SysDictItem[]
}) {
  return (
    <Select<string>
      {...props}
      options={items.map((item) => ({
        value: item.itemValue,
        label: item.itemLabel,
        disabled: item.status === 'DISABLED'
      }))}
    />
  )
}

export function MDictTag({ items, value }: { items: SysDictItem[]; value: string }) {
  const item = items.find((entry) => entry.itemValue === value)
  return <Tag>{item?.itemLabel ?? value}</Tag>
}

export function MPage({ children, ...header }: PageHeaderProps & { children: ReactNode }) {
  return (
    <div className="ck-page">
      <PageHeader {...header} />
      {children}
    </div>
  )
}

export function MCrudPage<T extends object>({
  header,
  filters,
  table,
  children
}: {
  header: PageHeaderProps
  filters?: ReactNode
  table: ComponentProps<typeof PageTable<T>>
  children?: ReactNode
}) {
  return (
    <MPage {...header}>
      {filters}
      <PageTable<T> {...table} />
      {children}
    </MPage>
  )
}
