import { useCallback, useEffect, useState } from 'react'
import { Button, Descriptions, Drawer, Form, Input, InputNumber, message, Select, Space, Tag } from '@/ui/controls'
import { notifyError } from '@/api/errors'
import { ENABLED_STATUS } from '@/constants/status'
import { useSubmitting } from '@/hooks/useSubmitting'
import { type SysApp, sysAppApi } from '@/modules/system/api'
import { FormDrawer, FormItem, PageHeader, StatusBadge } from '@/ui'
import PageTable from '@/components/PageTable'
import ListFilters from '@/ui/ListFilters'
import { usePermissionStore } from '@/stores/permissionStore'

/**
 * 应用管理：按授权区分查看详情、配置和启停。
 */
export default function SystemAppsPage() {
  const [loading, setLoading] = useState(false)
  const [apps, setApps] = useState<SysApp[]>([])
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<string>()
  const [detail, setDetail] = useState<SysApp>()
  const canCreate = usePermissionStore((s) => s.hasPermission('sys:app:create'))
  const canUpdate = usePermissionStore((s) => s.hasPermission('sys:app:update'))
  const filtered = apps.filter(
    (app) =>
      (!status || app.status === status) &&
      [app.name, app.code, app.homePath].some((v) => v?.toLowerCase().includes(keyword.toLowerCase()))
  )
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<SysApp | null>(null)
  const [form] = Form.useForm()
  const { submitting, run } = useSubmitting()
  const [statusTargetId, setStatusTargetId] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      setApps(await sysAppApi.list())
    } catch (err) {
      setApps([])
      notifyError(err, '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchData()
  }, [fetchData])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: 'ENABLED', sortOrder: 0 })
    setOpen(true)
  }

  const openEdit = (row: SysApp) => {
    setEditing(row)
    form.setFieldsValue({
      code: row.code,
      name: row.name,
      description: row.description,
      icon: row.icon,
      homePath: row.homePath,
      sortOrder: row.sortOrder ?? 0,
      status: row.status
    })
    setOpen(true)
  }

  const handleSubmit = () =>
    run(async () => {
      const values = await form.validateFields().catch(() => null)
      if (!values) return
      try {
        const payload = {
          code: values.code as string,
          name: values.name as string,
          description: values.description as string | undefined,
          icon: values.icon as string | undefined,
          homePath: values.homePath as string | undefined,
          sortOrder: values.sortOrder as number | undefined,
          status: values.status as string
        }
        if (editing) {
          await sysAppApi.update(editing.id, payload)
          message.success('应用已更新')
        } else {
          await sysAppApi.create(payload)
          message.success('应用已创建')
        }
        setOpen(false)
        await fetchData()
      } catch (err) {
        notifyError(err, '保存失败')
      }
    })

  const toggleStatus = (row: SysApp) =>
    run(async () => {
      setStatusTargetId(row.id)
      try {
        const next = row.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'
        await sysAppApi.update(row.id, {
          code: row.code,
          name: row.name,
          description: row.description,
          icon: row.icon,
          homePath: row.homePath,
          sortOrder: row.sortOrder,
          status: next
        })
        message.success(next === 'ENABLED' ? '已启用' : '已停用')
        await fetchData()
      } catch (err) {
        notifyError(err, '状态更新失败')
      } finally {
        setStatusTargetId(null)
      }
    })

  return (
    <div className="ck-page">
      <PageHeader
        title="应用管理"
        extra={
          canCreate && (
            <Button type="primary" onClick={openCreate}>
              新增应用
            </Button>
          )
        }
      />
      <PageTable<SysApp>
        dataSource={filtered}
        loading={loading}
        excel={{
          title: '应用管理',
          filters: { keyword, status },
          headers: ['应用名称', '应用编码', '默认入口', '菜单数', '权限数', '状态'],
          cells: (a) => [
            a.name,
            a.code,
            a.homePath ?? '',
            a.menuCount ?? '',
            a.permissionCount ?? '',
            ENABLED_STATUS[a.status]?.text ?? a.status
          ]
        }}
        toolbar={
          <>
            <ListFilters
              keyword={keyword}
              onKeyword={setKeyword}
              placeholder="搜索应用名称、编码或入口"
              statuses={ENABLED_STATUS}
              status={status}
              onStatus={setStatus}
              loading={loading}
              refresh={fetchData}
              onReset={() => {
                setKeyword('')
                setStatus(undefined)
              }}
            />
          </>
        }
        columns={[
          {
            title: '应用名称',
            dataIndex: 'name',
            sorter: (a, b) => a.name.localeCompare(b.name),
            render: (_, a) => (
              <Space>
                {a.name}
                {a.builtIn && <Tag>内置</Tag>}
              </Space>
            )
          },
          {
            title: '应用编码',
            dataIndex: 'code',
            render: (v) => <code>{v}</code>,
            sorter: (a, b) => a.code.localeCompare(b.code)
          },
          { title: '默认入口', dataIndex: 'homePath', render: (v) => v || '—' },
          { title: '菜单数', dataIndex: 'menuCount', render: (v) => v ?? '—' },
          { title: '权限数', dataIndex: 'permissionCount', render: (v) => v ?? '—' },
          {
            title: '状态',
            dataIndex: 'status',
            render: (v) => <StatusBadge code={v} map={ENABLED_STATUS} />
          },
          {
            title: '操作',
            render: (_, app) => (
              <Space>
                <Button type="link" onClick={() => setDetail(app)}>
                  查看详情
                </Button>
                {canUpdate && (
                  <>
                    <Button type="link" onClick={() => openEdit(app)}>
                      配置
                    </Button>
                    <Button
                      type="link"
                      danger={app.status === 'ENABLED'}
                      loading={submitting && statusTargetId === app.id}
                      onClick={() => void toggleStatus(app)}
                    >
                      {app.status === 'ENABLED' ? '停用' : '启用'}
                    </Button>
                  </>
                )}
              </Space>
            )
          }
        ]}
      />
      <Drawer title="应用详情" width={520} open={!!detail} onClose={() => setDetail(undefined)}>
        {detail && (
          <Descriptions
            column={1}
            items={[
              { key: 'name', label: '应用名称', children: detail.name },
              { key: 'code', label: '应用编码', children: <code>{detail.code}</code> },
              {
                key: 'status',
                label: '状态',
                children: <StatusBadge code={detail.status} map={ENABLED_STATUS} />
              },
              { key: 'path', label: '默认入口', children: detail.homePath || '—' },
              { key: 'menu', label: '菜单数', children: detail.menuCount ?? '—' },
              { key: 'permissions', label: '权限数', children: detail.permissionCount ?? '—' },
              { key: 'description', label: '应用描述', children: detail.description || '—' }
            ]}
          />
        )}
      </Drawer>
      <FormDrawer
        width={620}
        columns={2}
        title={editing ? '配置应用' : '新增应用'}
        open={open && (editing ? canUpdate : canCreate)}
        form={form}
        onSave={async () => {
          await handleSubmit()
        }}
        onClose={() => setOpen(false)}
      >
        <FormItem name="code" label="编码" rules={[{ required: true, message: '请输入编码' }]}>
          <Input placeholder="如：kitchen" disabled={!!editing?.builtIn} />
        </FormItem>
        <FormItem name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
          <Input />
        </FormItem>
        <FormItem name="icon" label="图标">
          <Input placeholder="如：CoffeeOutlined" />
        </FormItem>
        <FormItem name="homePath" label="默认入口">
          <Input placeholder="如：/kitchen/audits" />
        </FormItem>
        <FormItem name="sortOrder" label="排序">
          <InputNumber style={{ width: '100%' }} min={0} />
        </FormItem>
        <FormItem name="status" label="状态" rules={[{ required: true }]}>
          <Select
            options={[
              { value: 'ENABLED', label: '启用' },
              { value: 'DISABLED', label: '停用' }
            ]}
          />
        </FormItem>
        <FormItem name="description" label="描述" full>
          <Input.TextArea rows={2} />
        </FormItem>
      </FormDrawer>
    </div>
  )
}
