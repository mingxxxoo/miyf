import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Drawer, Input, InputNumber, message, Space, Typography } from '@/ui/controls'
import { notifyError } from '@/api/errors'
import { type IamPermission, iamPermissionApi } from '../../api'
import PermissionList, { confirmDiscard, domainLabel, usePermissionData } from '../../components/PermissionList'

/** 仅编辑展示信息，权限标识与接口归属由后端扫描维护。 */
export default function PermissionsPage() {
  const data = usePermissionData()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<IamPermission>()
  const [saving, setSaving] = useState(false)
  const editable = data.can('iam:permission:update')
  const rows = data.permissions
    .filter((p) => data.modules.has(p.id))
    .map((p) => ({ ...p, modules: [data.modules.get(p.id)!] }))
  const selected = rows.find((p) => p.code === draft?.code)
  const dirty =
    !!draft &&
    !!selected &&
    (selected.name !== draft.name ||
      selected.sortOrder !== draft.sortOrder ||
      (selected.description ?? '') !== (draft.description ?? ''))
  const groups = data.groups.filter((g) => selected && g.permissionIds?.includes(selected.id))
  const roles = data.roles.filter((r) => groups.some((g) => r.groupIds?.includes(g.id)))
  const close = (groupId?: string) => {
    if (saving) return
    confirmDiscard(dirty, () => {
      setDraft(undefined)
      if (groupId) navigate('/system/perm-groups?group=' + encodeURIComponent(groupId))
    })
  }
  const save = async () => {
    if (!draft || !editable || !dirty || saving || draft.sortOrder == null || !draft.name.trim()) return
    setSaving(true)
    try {
      await iamPermissionApi.update(draft.id, {
        code: draft.code,
        name: draft.name.trim(),
        sortOrder: draft.sortOrder,
        description: draft.description?.trim() ?? ''
      })
      message.success('权限信息已保存')
      setDraft(undefined)
      await data.reload(true)
    } catch (error) {
      notifyError(error, '保存权限失败')
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <PermissionList
        data={data}
        rows={rows}
        actions={(row) => (
          <Button type="link" onClick={() => setDraft(row)}>
            {editable ? '编辑' : '详情'}
          </Button>
        )}
      />
      <Drawer
        open={!!draft}
        title={editable ? '编辑权限' : '权限详情'}
        width={620}
        onClose={() => close()}
        footer={
          editable && (
            <Space wrap>
              <Typography.Text type="secondary">{dirty ? '有未保存的修改' : ''}</Typography.Text>
              <Button disabled={!dirty || saving} onClick={() => setDraft(selected)}>
                重置
              </Button>
              <Button
                type="primary"
                loading={saving}
                disabled={!dirty || !draft?.name.trim() || draft.sortOrder == null}
                onClick={save}
              >
                保存并刷新缓存
              </Button>
            </Space>
          )
        }
      >
        {draft && (
          <Space direction="vertical" size={22} style={{ width: '100%' }}>
            <Typography.Text type="secondary">
              大类 {domainLabel(draft.product)} 小类 {data.modules.get(draft.id)}
            </Typography.Text>
            <div className="iam-fields">
              <label>
                权限名称
                <Input
                  value={draft.name}
                  maxLength={128}
                  disabled={!editable || saving}
                  status={draft.name.trim() ? undefined : 'error'}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <label>
                排序
                <br />
                <InputNumber
                  value={draft.sortOrder ?? null}
                  disabled={!editable || saving}
                  precision={0}
                  min={-2147483648}
                  max={2147483647}
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      sortOrder: v ?? undefined
                    })
                  }
                />
              </label>
            </div>
            <div>
              权限标识（只读）
              <div className="iam-code">
                <Typography.Text code copyable>
                  {draft.code}
                </Typography.Text>
              </div>
            </div>
            <label>
              说明
              <Input.TextArea
                rows={3}
                maxLength={255}
                value={draft.description ?? ''}
                disabled={!editable || saving}
                placeholder="补充此权限的用途（选填）"
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </label>
            <div>
              所属权限组{' '}
              {!data.readGroups
                ? '无查看权限'
                : groups.length
                  ? groups.map((g) => (
                      <Button key={g.id} type="link" onClick={() => close(g.id)}>
                        {g.name} ›
                      </Button>
                    ))
                  : '暂无'}
            </div>
            <div>
              关联角色{' '}
              {!data.readRoles || !data.readGroups ? '无查看权限' : roles.map((r) => r.name).join('、') || '暂无'}
            </div>
          </Space>
        )}
      </Drawer>
    </>
  )
}
