import { forwardRef, useEffect, useRef, useState } from 'react'
import { Button, Checkbox, Modal, Space, Table as AntTable, type TableProps } from 'antd'
import { DownloadOutlined, SettingOutlined } from '@ant-design/icons'
import { type ExcelList, saveExcel } from '@/api/excel'
import { notifyError } from '@/api/errors'
import { usePreferences } from '@/stores/preferences'

// 组合控件保留静态成员和泛型，尺寸及样式由 Appearance 统一注入。
export {
  Input,
  Select,
  Form,
  Modal,
  Card,
  Popconfirm,
  Drawer,
  Statistic,
  Alert,
  Avatar,
  Badge,
  Breadcrumb,
  Cascader,
  Checkbox,
  Col,
  DatePicker,
  Descriptions,
  Divider,
  Dropdown,
  Empty,
  Flex,
  Image,
  InputNumber,
  Layout,
  List,
  Menu,
  Pagination,
  Popover,
  Progress,
  Radio,
  Rate,
  Result,
  Row,
  Segmented,
  Skeleton,
  Space,
  Spin,
  Steps,
  Switch,
  Tabs,
  Tag,
  TimePicker,
  Tooltip,
  Transfer,
  Tree,
  TreeSelect,
  Typography,
  Upload,
  message,
  notification,
  type TableProps,
  type FormInstance,
  type MenuProps,
  type UploadProps
} from 'antd'

export const MButton = forwardRef<React.ComponentRef<typeof Button>, React.ComponentPropsWithoutRef<typeof Button>>(
  (props, ref) => {
    return <Button {...props} ref={ref} />
  }
)
export { MButton as Button }

/** 只处理列定义和分页信息，单元格中的业务数据始终保留原值。 */
export function MTable<T extends object>({
  toolbar,
  excel,
  ...props
}: TableProps<T> & {
  toolbar?: React.ReactNode
  excel?: ExcelList<T>
}) {
  const density = usePreferences((s) => s.settings.density)
  const [hidden, setHidden] = useState<string[]>([])
  const [draft, setDraft] = useState<string[]>()
  const [selected, setSelected] = useState<React.Key[]>([])
  const [exporting, setExporting] = useState(false)
  const scope = JSON.stringify([excel?.title, excel?.filters])
  const sorted = useRef<T[] | undefined>(undefined)
  useEffect(() => {
    setSelected([])
    sorted.current = undefined
  }, [scope])
  const { columns, pagination, loading, dataSource } = props
  const page = pagination || {}
  const { total, pageSize, onChange } = page
  const current = page.current ?? 1
  const last = Math.max(1, Math.ceil((page.total ?? 0) / (page.pageSize || 8)))
  const adjusted = useRef('')
  useEffect(() => {
    if (loading || total == null || !onChange) return
    if (current <= last || dataSource?.length) {
      adjusted.current = ''
      return
    }
    if (adjusted.current !== current + ':' + last) {
      adjusted.current = current + ':' + last
      onChange(last, pageSize || 8)
    }
  }, [current, last, loading, dataSource, onChange, pageSize, total])
  const choices =
    columns?.flatMap((col, index) =>
      typeof col.title === 'string' && col.title !== '操作'
        ? [{ key: String(col.key ?? col.title ?? index), label: col.title }]
        : []
    ) ?? []
  const visible = columns?.flatMap((col, index) => {
    if (hidden.includes(String(col.key ?? col.title ?? index))) return []
    if (typeof col.title !== 'string') return [col]
    const label = col.title
    const onCell: NonNullable<typeof col.onCell> = (record, index) => ({
      ...col.onCell?.(record, index),
      'data-label': label
    })
    return [{ ...col, onCell, fixed: col.fixed ?? (col.title === '操作' ? ('right' as const) : undefined) }]
  })
  const tools = choices.length > 1 && (pagination !== false || columns?.some((col) => col.title === '操作'))
  const hiddenCount = choices.filter(({ key }) => hidden.includes(key)).length
  const keys = props.rowSelection?.selectedRowKeys ?? selected
  const fields = excel?.headers.filter((name) => visible?.some((col) => col.title === name)) ?? []
  const keyOf = (row: T) =>
    typeof props.rowKey === 'function' ? props.rowKey(row) : (row[(props.rowKey ?? 'id') as keyof T] as React.Key)
  const download = async (selection: React.Key[]) => {
    if (!excel || !fields.length || exporting) return
    setExporting(true)
    try {
      if (excel.cells) {
        const wanted = new Set(selection)
        const rows = new Map(dataSource?.map((row) => [keyOf(row), row]))
        const order = sorted.current?.map(keyOf)
        const source =
          order && order.length === rows.size && order.every((id) => rows.has(id))
            ? order.map((id) => rows.get(id)!)
            : [...rows.values()]
        const indexes = fields.map((name) => excel.headers.indexOf(name))
        const cells = excel.cells
        const records = source
          .filter((row) => !wanted.size || wanted.has(keyOf(row)))
          .map((row) => {
            const values = cells(row)
            return indexes.map((i) => String(values[i] ?? ''))
          })
        if (!records.length) throw new Error('没有可导出的记录')
        await saveExcel(excel.title, '/admin/table/excel', [fields, ...records])
      } else {
        await saveExcel(excel.title, excel.url, { ...excel.filters, selectedIds: selection.map(String) }, fields)
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) notifyError(error, '导出失败')
    } finally {
      setExporting(false)
    }
  }
  return (
    <>
      {(tools || toolbar || excel) && (
        <div className={toolbar ? 'list-tools list-tools-inline' : 'list-tools'}>
          {toolbar}
          {excel && (
            <Button
              type="text"
              title={keys.length ? '下载已选记录' : '下载筛选结果'}
              aria-label="下载 Excel"
              loading={exporting}
              icon={<DownloadOutlined />}
              disabled={!!loading || !fields.length || !dataSource?.length}
              onClick={() => download(keys)}
            />
          )}
          {tools && (
            <Button
              type="text"
              title={hiddenCount ? `设置显示字段（已隐藏 ${hiddenCount} 列）` : '设置显示字段'}
              className={hiddenCount ? 'has-hidden-columns' : undefined}
              aria-label="设置显示字段"
              aria-haspopup="dialog"
              icon={<SettingOutlined />}
              onClick={() => setDraft(hidden)}
            />
          )}
        </div>
      )}
      {excel && selected.length > 0 && !props.rowSelection && (
        <div className="list-selection" aria-live="polite">
          已选 {selected.length} 条
          <Button
            type="link"
            size="small"
            disabled={!!loading || exporting || !fields.length || !dataSource?.length}
            onClick={() => download([])}
          >
            下载全部 {page.total ?? dataSource?.length} 条
          </Button>
          <Button type="link" size="small" onClick={() => setSelected([])}>
            取消选择
          </Button>
        </div>
      )}
      <Modal
        title="设置显示字段"
        width={420}
        open={!!draft}
        onCancel={() => setDraft(undefined)}
        footer={
          <Space>
            <Button disabled={!draft?.length} onClick={() => setDraft([])}>
              恢复全部
            </Button>
            <Button
              type="primary"
              onClick={() => {
                setHidden(draft ?? [])
                setDraft(undefined)
              }}
            >
              应用
            </Button>
          </Space>
        }
      >
        {excel && <p className="ck-muted">下载仅包含已显示且允许导出的字段。</p>}
        <div className="table-column-options">
          {choices.map(({ key, label }, i) => (
            <Checkbox
              key={key}
              checked={!draft?.includes(key)}
              disabled={i === 0}
              onChange={(e) => setDraft(e.target.checked ? draft?.filter((k) => k !== key) : [...(draft ?? []), key])}
            >
              {label}
              {i === 0 && <small>始终显示</small>}
            </Checkbox>
          ))}
        </div>
      </Modal>
      <AntTable<T>
        {...props}
        columns={visible}
        size={tools ? density : (props.size ?? density)}
        rowSelection={
          props.rowSelection ??
          (excel
            ? {
                selectedRowKeys: selected,
                preserveSelectedRowKeys: true,
                onChange: setSelected,
                columnWidth: 44
              }
            : undefined)
        }
        onChange={(pagination, filters, sorter, extra) => {
          if (excel?.cells) sorted.current = extra.currentDataSource
          props.onChange?.(pagination, filters, sorter, extra)
        }}
        className={[props.className, tools && !props.scroll?.y && !props.virtual ? 'responsive-list' : '']
          .filter(Boolean)
          .join(' ')}
        scroll={{ x: 'max-content', ...props.scroll }}
        pagination={
          pagination === false
            ? false
            : {
                defaultPageSize: 8,
                pageSizeOptions: [5, 8, 10, 20, 50],
                showSizeChanger: !page.pageSize || !!page.onChange,
                ...pagination,
                showTotal: (count) => `共 ${count} 条`
              }
        }
      />
    </>
  )
}

MTable.Column = AntTable.Column
export { MTable as Table }
