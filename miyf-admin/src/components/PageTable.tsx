import { Card, Table, type TableProps } from '@/ui/controls'
import type { ExcelList } from '@/api/excel'

type PageTableProps<T extends object> = Omit<TableProps<T>, 'title'> & {
  title?: string

  extra?: React.ReactNode
  toolbar?: React.ReactNode
  excel?: ExcelList<T>
}

export default function PageTable<T extends object>({
  title,

  extra,

  ...tableProps
}: PageTableProps<T>) {
  return (
    <Card title={title} extra={extra} bordered={false}>
      <Table<T>
        rowKey="id"

        pagination={{ showSizeChanger: true, showTotal: (t) => `共 ${t} 条` }}

        {...tableProps}
      />
    </Card>
  )
}
