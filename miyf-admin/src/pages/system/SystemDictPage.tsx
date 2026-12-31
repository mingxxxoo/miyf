import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Button,
  Card,
  Drawer,
  Form,
  Input,
  InputNumber,
  message,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography
} from '@/ui/controls'
import type { ColumnsType } from 'antd/es/table'
import { notifyError } from '@/api/errors'
import { ENABLED_STATUS } from '@/constants/status'
import { useSubmitting } from '@/hooks/useSubmitting'
import { sysDictApi, type SysDictItem, type SysDictType } from '@/modules/system/api'
import { EmptyState, FormItem, FormModal, PageHeader, StatusBadge } from '@/ui'

import { useAuthStore } from '@/stores/authStore'

const applications = [
  { value: 'globe', label: '全局' },
  { value: 'kitchen', label: '厨房' },
  { value: 'health', label: '健康' }
]

export default function SystemDictPage() {
  const permissions = useAuthStore((s) => s.permissions)
  const can = (action: string) => permissions.includes('*') || permissions.includes('sys:dict:' + action)
  const [scope, setScope] = useState('all')
  const itemRequest = useRef(0)
  const [typeLoading, setTypeLoading] = useState(false)
  const [types, setTypes] = useState<SysDictType[]>([])
  const [items, setItems] = useState<SysDictItem[]>([])
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null)
  const [typeKeyword, setTypeKeyword] = useState('')
  const [typeOpen, setTypeOpen] = useState(false)
  const [itemOpen, setItemOpen] = useState(false)
  const [editingType, setEditingType] = useState<SysDictType | null>(null)
  const [editingItem, setEditingItem] = useState<SysDictItem | null>(null)
  const [typeForm] = Form.useForm()
  const [itemForm] = Form.useForm()
  const { submitting, run } = useSubmitting()

  const [status, setStatus] = useState<string>()
  const selectedType = types.find((t) => t.id === selectedTypeId)
  const activeId = selectedType?.id

  const grouped = useMemo(() => {
    const result = new Map<string, SysDictItem[]>()
    for (const item of items) {
      if (!result.has(item.typeId)) result.set(item.typeId, [])
      result.get(item.typeId)!.push(item)
    }
    return result
  }, [items])

  const query = typeKeyword.trim().toLowerCase()
  const matches = (text: string) => text.toLowerCase().includes(query)
  const filtered = types.filter(
    (t) =>
      (scope === 'all' || scope === t.application) &&
      (!status || status === t.status) &&
      (matches(t.name) ||
        matches(t.code) ||
        grouped.get(t.id)?.some((item) => matches(item.itemValue) || matches(item.itemLabel)))
  )

  const fetchTypes = useCallback(async () => {
    const id = ++itemRequest.current
    setTypeLoading(true)
    try {
      const [list, entries] = await Promise.all([sysDictApi.listTypes(), sysDictApi.listAllItems()])
      if (id !== itemRequest.current) return
      setItems(entries)
      setTypes(list)
      setSelectedTypeId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev
        return null
      })
    } catch (err) {
      if (id !== itemRequest.current) return
      setTypes([])
      notifyError(err, '加载字典类型失败')
    } finally {
      if (id === itemRequest.current) setTypeLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchTypes()
    return () => {
      itemRequest.current += 1
    }
  }, [fetchTypes])

  const openCreateType = () => {
    setEditingType(null)
    typeForm.resetFields()
    typeForm.setFieldsValue({ application: scope === 'all' ? 'globe' : scope, status: 'ENABLED', sortOrder: 0 })
    setTypeOpen(true)
  }

  const openEditType = (row: SysDictType) => {
    setEditingType(row)
    typeForm.setFieldsValue({
      application: row.application,
      code: row.code,
      name: row.name,
      description: row.description,
      status: row.status,
      sortOrder: row.sortOrder ?? 0
    })
    setTypeOpen(true)
  }

  const submitType = () =>
    run(async () => {
      const values = await typeForm.validateFields().catch(() => null)
      if (!values) return
      const payload = {
        application: values.application as string,
        code: values.code as string,
        name: values.name as string,
        description: values.description as string | undefined,
        status: values.status as string,
        sortOrder: values.sortOrder as number | undefined
      }
      try {
        if (editingType) {
          await sysDictApi.updateType(editingType.id, payload)
          message.success('字典类型已更新')
        } else {
          const created = await sysDictApi.createType(payload)
          message.success('字典类型已创建')
          setSelectedTypeId(created.id)
          setScope(created.application)
          setStatus(undefined)
          setTypeKeyword('')
        }
        setTypeOpen(false)
        await fetchTypes()
      } catch (err) {
        notifyError(err, '保存失败')
      }
    })

  const deleteType = (id: string) =>
    run(async () => {
      try {
        await sysDictApi.removeType(id)
        message.success('已删除')
        if (selectedTypeId === id) setSelectedTypeId(null)
        await fetchTypes()
      } catch (err) {
        notifyError(err, '删除失败')
      }
    })

  const openCreateItem = () => {
    if (!activeId) {
      message.warning('请先选择字典类型')
      return
    }
    setEditingItem(null)
    itemForm.resetFields()
    itemForm.setFieldsValue({ status: 'ENABLED', sortOrder: 0, typeId: activeId })
    setItemOpen(true)
  }

  const openEditItem = (row: SysDictItem) => {
    setEditingItem(row)
    itemForm.setFieldsValue({
      typeId: row.typeId,
      itemValue: row.itemValue,
      itemLabel: row.itemLabel,
      sortOrder: row.sortOrder ?? 0,
      status: row.status,
      remark: row.remark
    })
    setItemOpen(true)
  }

  const submitItem = () =>
    run(async () => {
      const values = await itemForm.validateFields().catch(() => null)
      if (!values) return
      const payload = {
        typeId: (values.typeId as string) || activeId!,
        itemValue: values.itemValue as string,
        itemLabel: values.itemLabel as string,
        sortOrder: values.sortOrder as number | undefined,
        status: values.status as string,
        remark: values.remark as string | undefined
      }
      try {
        if (editingItem) {
          await sysDictApi.updateItem(editingItem.id, payload)
          message.success('字典项已更新')
        } else {
          await sysDictApi.createItem(payload)
          message.success('字典项已创建')
        }
        setItemOpen(false)
        await fetchTypes()
      } catch (err) {
        notifyError(err, '保存失败')
      }
    })

  const deleteItem = (row: SysDictItem) =>
    run(async () => {
      if (row.status === 'ENABLED') {
        message.warning('使用中的字典项请先停用')
        return
      }
      try {
        await sysDictApi.removeItem(row.id)
        message.success('已删除')
        await fetchTypes()
      } catch (err) {
        notifyError(err, '删除失败')
      }
    })

  const itemColumns: ColumnsType<SysDictItem> = [
    { title: '值', dataIndex: 'itemValue', width: 140 },
    { title: '标签', dataIndex: 'itemLabel' },
    { title: '排序', dataIndex: 'sortOrder', width: 80 },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (v: string) => <StatusBadge code={v} map={ENABLED_STATUS} />
    },
    {
      title: '操作',
      width: 150,
      render: (_, row) => {
        const enabled = row.status === 'ENABLED'
        const deleteBtn = (
          <Button type="link" size="small" danger disabled={enabled}>
            删除
          </Button>
        )
        return (
          <Space>
            <Button type="link" size="small" disabled={!can('update')} onClick={() => openEditItem(row)}>
              编辑
            </Button>
            {!can('delete') ? null : enabled ? (
              <Tooltip title="使用中的字典项请先停用">{deleteBtn}</Tooltip>
            ) : (
              <Popconfirm title="确认删除该字典项？" onConfirm={() => void deleteItem(row)}>
                {deleteBtn}
              </Popconfirm>
            )}
          </Space>
        )
      }
    }
  ]

  return (
    <div className="ck-page">
      <PageHeader title="数据字典" description="维护字典类型与字典项；使用中的字典项需先停用再删除" />

      <Tabs
        activeKey={scope}
        onChange={setScope}
        items={[
          { key: 'all', label: `全部 (${types.length})` },
          ...applications.map((a) => ({
            key: a.value,
            label: `${a.label} (${types.filter((t) => t.application === a.value).length})`
          }))
        ]}
      />
      <Card>
        <Space wrap>
          <Input.Search
            allowClear
            placeholder="名称、编码、值或标签"
            style={{ width: 210 }}
            value={typeKeyword}
            onChange={(e) => setTypeKeyword(e.target.value)}
          />
          <Select
            allowClear
            placeholder="全部状态"
            style={{ width: 124 }}
            value={status}
            onChange={setStatus}
            options={[
              { value: 'ENABLED', label: '启用' },
              { value: 'DISABLED', label: '禁用' }
            ]}
          />
          <Button
            onClick={() => {
              setTypeKeyword('')
              setStatus(undefined)
            }}
          >
            重置
          </Button>
          <Button loading={typeLoading} onClick={fetchTypes}>
            刷新
          </Button>
          <Button type="primary" disabled={!can('create')} onClick={openCreateType}>
            新增字典
          </Button>
        </Space>
        <Table<SysDictType>
          key={scope + typeKeyword + status}
          rowKey="id"
          loading={typeLoading}
          dataSource={filtered}
          excel={{
            title: '数据字典',
            filters: { scope, typeKeyword, status },
            headers: ['字典名称', '编码', '所属应用', '字典值', '项数', '排序', '状态'],
            cells: (row) => [
              row.name,
              row.code,
              row.application,
              grouped
                .get(row.id)
                ?.map((item) => item.itemLabel + '=' + item.itemValue)
                .join('、') ?? '',
              grouped.get(row.id)?.length ?? 0,
              row.sortOrder ?? 0,
              ENABLED_STATUS[row.status]?.text ?? row.status
            ]
          }}
          columns={[
            {
              title: '字典名称',
              dataIndex: 'name',
              sorter: (a, b) => a.name.localeCompare(b.name)
            },
            { title: '编码', dataIndex: 'code', render: (v) => <code>{v}</code> },
            {
              title: '所属应用',
              dataIndex: 'application',
              render: (v) => <Tag>{applications.find((a) => a.value === v)?.label ?? v}</Tag>
            },
            {
              title: '字典值',
              render: (_, row) => {
                const entries = grouped.get(row.id) ?? []
                return entries.length ? (
                  <Space size={4} wrap>
                    {entries.slice(0, 3).map((item) => (
                      <Tag key={item.id} color={item.status === 'ENABLED' ? 'processing' : 'default'}>
                        {item.itemLabel}
                      </Tag>
                    ))}
                    {entries.length > 3 && <small>+{entries.length - 3}</small>}
                  </Space>
                ) : (
                  '暂无字典项'
                )
              }
            },
            { title: '项数', render: (_, row) => grouped.get(row.id)?.length ?? 0 },
            {
              title: '排序',
              dataIndex: 'sortOrder',
              sorter: (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
            },
            {
              title: '状态',
              dataIndex: 'status',
              render: (v) => <StatusBadge code={v} map={ENABLED_STATUS} />
            },
            {
              title: '操作',
              render: (_, row) => (
                <Space>
                  <Button type="link" onClick={() => setSelectedTypeId(row.id)}>
                    维护字典项
                  </Button>
                  {can('update') && (
                    <Button type="link" onClick={() => openEditType(row)}>
                      编辑
                    </Button>
                  )}
                  {can('delete') && (
                    <Popconfirm
                      title={`确认删除「${row.name}」及其全部 ${grouped.get(row.id)?.length ?? 0} 个字典项？`}
                      onConfirm={() => void deleteType(row.id)}
                    >
                      <Button type="link" danger>
                        删除
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              )
            }
          ]}
        />
      </Card>
      <Drawer
        width={620}
        open={!!selectedType}
        title="维护字典项"
        onClose={() => setSelectedTypeId(null)}
        extra={
          <Button type="primary" disabled={!activeId || !can('create')} onClick={openCreateItem}>
            新增字典项
          </Button>
        }
      >
        <Typography.Title level={4}>{selectedType?.name}</Typography.Title>
        <Tag>{applications.find((a) => a.value === selectedType?.application)?.label}</Tag>
        <code>{selectedType?.code}</code>
        <Typography.Paragraph type="secondary">{selectedType?.description}</Typography.Paragraph>
        <Table<SysDictItem>
          rowKey="id"
          size="small"
          loading={typeLoading}
          columns={itemColumns}
          dataSource={activeId ? (grouped.get(activeId) ?? []) : []}
          pagination={false}
          locale={{
            emptyText: <EmptyState description="暂无字典项" />
          }}
        />
      </Drawer>

      <FormModal
        title={editingType ? '编辑字典类型' : '新增字典类型'}
        open={typeOpen}
        form={typeForm}
        confirmLoading={submitting}
        onOk={() => void submitType()}
        onCancel={() => setTypeOpen(false)}
      >
        <FormItem name="application" label="所属应用" rules={[{ required: true }]}>
          <Select options={applications} disabled={!!editingType} />
        </FormItem>
        <FormItem name="code" label="编码" rules={[{ required: true }]}>
          <Input placeholder="如：common_status" disabled={!!editingType} />
        </FormItem>
        <FormItem name="name" label="名称" rules={[{ required: true }]}>
          <Input />
        </FormItem>
        <FormItem name="status" label="状态" rules={[{ required: true }]}>
          <Select
            options={[
              { value: 'ENABLED', label: '启用' },
              { value: 'DISABLED', label: '禁用' }
            ]}
          />
        </FormItem>
        <FormItem name="sortOrder" label="排序">
          <InputNumber style={{ width: '100%' }} min={0} />
        </FormItem>
        <FormItem name="description" label="说明" full>
          <Input.TextArea rows={2} />
        </FormItem>
      </FormModal>

      <FormModal
        title={editingItem ? '编辑字典项' : '新增字典项'}
        open={itemOpen}
        form={itemForm}
        confirmLoading={submitting}
        onOk={() => void submitItem()}
        onCancel={() => setItemOpen(false)}
      >
        <FormItem name="typeId" hidden>
          <Input />
        </FormItem>
        <FormItem name="itemValue" label="字典值" rules={[{ required: true }]}>
          <Input placeholder="如：ENABLED" disabled={!!editingItem} />
        </FormItem>
        <FormItem name="itemLabel" label="显示标签" rules={[{ required: true }]}>
          <Input placeholder="如：启用" />
        </FormItem>
        <FormItem name="status" label="状态" rules={[{ required: true }]}>
          <Select
            options={[
              { value: 'ENABLED', label: '启用' },
              { value: 'DISABLED', label: '禁用' }
            ]}
          />
        </FormItem>
        <FormItem name="sortOrder" label="排序">
          <InputNumber style={{ width: '100%' }} min={0} />
        </FormItem>
        <FormItem name="remark" label="备注" full>
          <Input.TextArea rows={2} />
        </FormItem>
      </FormModal>
    </div>
  )
}
