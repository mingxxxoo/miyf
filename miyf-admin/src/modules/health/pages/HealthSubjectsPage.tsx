import { useState } from 'react'
import { useServerPage } from '@/hooks/useServerPage'
import { useSubmitting } from '@/hooks/useSubmitting'
import { usePermissionStore } from '@/stores/permissionStore'
import { Button, Form, Input, InputNumber, message, Modal, Popconfirm, Select, Space } from '@/ui/controls'
import { healthApi, type HealthSubject } from '@/modules/health/api'
import { MPage, MPermissionButton, MSearchForm, PageTable, StatusBadge } from '@/ui'
import { ENABLED_STATUS } from '@/constants/status'

/**
 * 健康主体 CRUD。
 */
export default function HealthSubjectsPage() {
  const { loading, data: rows, search, fetchData, pagination } = useServerPage(healthApi.pageSubjects, '')
  const { submitting, run } = useSubmitting()
  const canDelete = usePermissionStore((s) => s.hasPermission('health:subject:delete'))
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<HealthSubject | null>(null)
  const [form] = Form.useForm()

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ gender: 'UNKNOWN', status: 'ENABLED' })
    setOpen(true)
  }

  const openEdit = (row: HealthSubject) => {
    setEditing(row)
    form.setFieldsValue({
      displayName: row.displayName,
      gender: row.gender || 'UNKNOWN',
      birthDate: row.birthDate,
      heightCm: row.heightCm,
      status: row.status || 'ENABLED',
      remark: row.remark
    })
    setOpen(true)
  }

  const onSave = async () => {
    const values = await form.validateFields().catch(() => null)
    if (!values) return
    try {
      if (editing) {
        await healthApi.updateSubject(editing.id, values)
      } else {
        await healthApi.createSubject(values)
      }
      message.success('已保存')
      setOpen(false)
      await fetchData()
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存失败')
    }
  }

  const onRemove = async (id: string) => {
    try {
      await healthApi.removeSubject(id)
      message.success('已删除')
      await fetchData()
    } catch (err) {
      message.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  return (
    <MPage title="健康主体">
      <MSearchForm
        loading={loading}
        onSearch={(values) => search(String(values.keyword ?? ''))}
        fields={[
          {
            name: 'keyword',
            label: '姓名',
            element: <Input allowClear placeholder="搜索姓名" />
          }
        ]}
      />
      <PageTable<HealthSubject>
        title="健康主体"
        extra={
          <Space>
            <MPermissionButton permission="health:subject:create" type="primary" onClick={openCreate}>
              新建
            </MPermissionButton>
            <Button loading={loading} onClick={fetchData}>
              刷新
            </Button>
          </Space>
        }
        rowKey="id"
        loading={loading}
        dataSource={rows}
        pagination={pagination}
        columns={[
          { title: '姓名', dataIndex: 'displayName' },
          { title: '性别', dataIndex: 'gender', width: 100 },
          { title: '出生日期', dataIndex: 'birthDate', width: 130 },
          { title: '身高(cm)', dataIndex: 'heightCm', width: 100 },
          {
            title: '状态',
            dataIndex: 'status',
            width: 100,
            render: (v: string) => <StatusBadge code={v} map={ENABLED_STATUS} />
          },
          { title: '备注', dataIndex: 'remark', ellipsis: true },
          {
            title: '操作',
            width: 160,
            render: (_, row) => (
              <Space>
                <MPermissionButton
                  permission="health:subject:update"
                  type="link"
                  size="small"
                  onClick={() => openEdit(row)}
                >
                  编辑
                </MPermissionButton>
                {canDelete && (
                  <Popconfirm title="确认删除？" onConfirm={() => run(() => onRemove(row.id))}>
                    <Button type="link" size="small" danger>
                      删除
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            )
          }
        ]}
      />
      <Modal
        title={editing ? '编辑主体' : '新建主体'}
        open={open}
        onCancel={() => setOpen(false)}
        confirmLoading={submitting}
        onOk={() => void run(onSave)}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item name="displayName" label="姓名" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="gender" label="性别">
            <Select
              options={[
                { value: 'UNKNOWN', label: '未知' },
                { value: 'MALE', label: '男' },
                { value: 'FEMALE', label: '女' }
              ]}
            />
          </Form.Item>
          <Form.Item name="birthDate" label="出生日期">
            <Input placeholder="YYYY-MM-DD" />
          </Form.Item>
          <Form.Item name="heightCm" label="身高(cm)">
            <InputNumber style={{ width: '100%' }} min={0} max={300} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select
              options={[
                { value: 'ENABLED', label: '启用' },
                { value: 'DISABLED', label: '停用' }
              ]}
            />
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </MPage>
  )
}
