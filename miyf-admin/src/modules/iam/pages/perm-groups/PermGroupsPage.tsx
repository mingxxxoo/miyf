import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PlusOutlined } from '@ant-design/icons'
import {
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Tag,
  Typography
} from '@/ui/controls'
import { notifyError } from '@/api/errors'
import { type IamPermGroup, iamPermGroupApi } from '../../api'
import PermissionCheckTree from '../../components/PermissionCheckTree'
import PermissionList, {
  confirmDiscard,
  domain,
  domainLabel,
  domains,
  usePermissionData
} from '../../components/PermissionList'

type GroupFields = Pick<IamPermGroup, 'code' | 'name' | 'sortOrder' | 'product' | 'description'>

/** 内置组允许查看授权，手工组的资料与授权分开提交。 */
export default function PermGroupsPage() {
  const data = usePermissionData()
  const [params, setParams] = useSearchParams()
  const [active, setActive] = useState<IamPermGroup>()
  const [ids, setIds] = useState<string[]>([])
  const [editing, setEditing] = useState<IamPermGroup | 'create'>()
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm<GroupFields>()
  const canEdit = data.can('iam:perm-group:update')
  const canCreate = data.can('iam:perm-group:create')
  const canDelete = data.can('iam:perm-group:delete')
  const writable = !!active && active.scope == null && canEdit && data.readApis
  const original = new Set(active?.permissionIds)
  const dirty = ids.length !== original.size || ids.some((id) => !original.has(id))
  const rows = data.groups.map((g) => ({
    ...g,
    count: g.permissionIds?.length ?? 0,
    modules: [...new Set((g.permissionIds ?? []).flatMap((id) => data.modules.get(id) ?? []))]
  }))
  const open = (group: IamPermGroup) => {
    setActive(group)
    setIds(group.permissionIds ?? [])
  }
  useEffect(() => {
    const id = params.get('group')
    if (!id || data.loading || !data.time) return
    const group = data.groups.find((g) => g.id === id)
    if (group) open(group)
    else message.warning('权限组不存在')
    const next = new URLSearchParams(params)
    next.delete('group')
    setParams(next, { replace: true })
  }, [params, setParams, data.loading, data.time, data.groups])

  const submit = async (action: () => Promise<void>) => {
    if (saving) return
    setSaving(true)
    try {
      await action()
      await data.reload(true)
    } catch (error) {
      notifyError(error, '权限组操作失败')
    } finally {
      setSaving(false)
    }
  }
  const saveGroup = (values: GroupFields) =>
    submit(async () => {
      if (!editing) return
      const fields = {
        ...values,
        name: values.name.trim(),
        code: values.code.trim(),
        description: values.description?.trim() ?? ''
      }
      if (editing === 'create' && canCreate) {
        const created = await iamPermGroupApi.create({ ...fields, permissionIds: [] })
        if (canEdit && data.readApis) open(created)
      } else if (editing !== 'create' && editing.scope == null && canEdit) {
        await iamPermGroupApi.update(editing.id, fields)
      } else return
      setEditing(undefined)
      message.success('权限组已保存')
    })
  const saveGrants = () =>
    submit(async () => {
      if (!writable || !active || !dirty) return
      const codes = new Map(data.permissions.map((p) => [p.id, p.code]))
      await iamPermGroupApi.update(active.id, {
        ...active,
        permissionIds: ids,
        permissionCodes: ids.map((id) => codes.get(id) ?? '')
      })
      setActive(undefined)
      message.success('已保存授权，后续请求按最新权限校验')
    })
  const initial =
    editing && editing !== 'create'
      ? {
          ...editing,
          product: domain(editing.product)
        }
      : { product: 'basic', sortOrder: 0 }
  const lockedDomain = !!editing && editing !== 'create' && !!editing.permissionIds?.length

  return (
    <>
      <PermissionList
        data={data}
        rows={rows}
        groups
        extra={
          canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing('create')}>
              新增权限组
            </Button>
          )
        }
        name={(g) => (
          <Space>
            {g.name}
            {g.scope != null && <Tag>内置 · 只读</Tag>}
          </Space>
        )}
        actions={(g) => (
          <Space size={0}>
            <Button type="link" onClick={() => open(g)}>
              {g.scope == null && canEdit && data.readApis ? '分配权限' : '查看权限'}
            </Button>
            {g.scope == null && canEdit && (
              <Button type="link" onClick={() => setEditing(g)}>
                编辑
              </Button>
            )}
            {g.scope == null && canDelete && (
              <Popconfirm
                title={`删除权限组「${g.name}」及其授权关系？`}
                okText="删除"
                cancelText="取消"
                onConfirm={() =>
                  submit(async () => {
                    await iamPermGroupApi.remove(g.id)
                    message.success('权限组已删除')
                  })
                }
              >
                <Button type="link" danger disabled={saving}>
                  删除
                </Button>
              </Popconfirm>
            )}
          </Space>
        )}
      />
      <Modal
        open={!!editing}
        destroyOnClose
        title={editing === 'create' ? '新增权限组' : '编辑权限组'}
        confirmLoading={saving}
        onOk={() => form.submit()}
        okText="保存"
        cancelText="取消"
        onCancel={() => !saving && confirmDiscard(form.isFieldsTouched(), () => setEditing(undefined))}
      >
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          initialValues={initial}
          onFinish={saveGroup}
          disabled={saving}
        >
          <Form.Item
            label="权限组名称"
            name="name"
            rules={[{ required: true, whitespace: true, message: '请输入名称' }]}
          >
            <Input maxLength={128} />
          </Form.Item>
          <Form.Item
            label="权限组编码"
            name="code"
            rules={[{ required: true, whitespace: true, message: '请输入编码' }]}
          >
            <Input disabled={editing !== 'create' || saving} maxLength={64} />
          </Form.Item>
          <Form.Item
            label="大类"
            name="product"
            rules={[{ required: true }]}
            extra={lockedDomain ? '请先清空并保存原产品域的权限，再切换大类。' : undefined}
          >
            <Select options={domains} disabled={lockedDomain || saving} />
          </Form.Item>
          <Form.Item label="排序" name="sortOrder" rules={[{ required: true, message: '请输入排序' }]}>
            <InputNumber precision={0} min={-2147483648} max={2147483647} />
          </Form.Item>
          <Form.Item label="说明" name="description">
            <Input.TextArea rows={3} maxLength={255} />
          </Form.Item>
        </Form>
      </Modal>
      <Drawer
        title={writable ? '分配权限' : '查看权限'}
        width={620}
        open={!!active}
        destroyOnClose
        onClose={() => !saving && confirmDiscard(dirty, () => setActive(undefined))}
        footer={
          <Space wrap>
            已选 {ids.length} 项 {dirty && <Tag color="orange">未保存</Tag>}
            {writable && (
              <>
                <Button disabled={!dirty || saving} onClick={() => setIds(active?.permissionIds ?? [])}>
                  重置
                </Button>
                <Button type="primary" loading={saving} disabled={!dirty} onClick={saveGrants}>
                  保存并刷新缓存
                </Button>
              </>
            )}
          </Space>
        }
      >
        {active && (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Typography.Title level={4}>
              {active.name} {active.scope != null && <Tag>内置 · 只读</Tag>}
            </Typography.Title>
            <Typography.Text type="secondary">
              {domainLabel(active.product)} / {active.code} · 排序 {active.sortOrder ?? 0}
            </Typography.Text>
            {active.description && <div>{active.description}</div>}
            <Typography.Text strong>接口权限</Typography.Text>
            {data.readApis ? (
              <PermissionCheckTree
                key={active.id}
                value={ids}
                permissions={data.permissions}
                productFilter={domain(active.product)}
                onChange={writable && !saving ? setIds : undefined}
                height={420}
              />
            ) : (
              <Typography.Text type="secondary">无接口权限列表查看权限</Typography.Text>
            )}
          </Space>
        )}
      </Drawer>
    </>
  )
}
