import {useCallback, useEffect, useMemo, useState} from 'react'
import {
    Button,
    Card,
    Form,
    Input,
    InputNumber,
    message,
    Popconfirm,
    Select,
    Space,
    Switch,
    Table,
    Tag,
    Typography
} from '@/ui/controls'
import type {ColumnsType} from 'antd/es/table'
import {notifyError} from '@/api/errors'
import {useSubmitting} from '@/hooks/useSubmitting'
import {type SysConfig, sysConfigApi} from '@/modules/system/api'
import {type ChangeItem, ChangeSummaryModal, FormDrawer, FormItem, PageHeader, StatusBadge} from '@/ui'
import ListFilters from '@/ui/ListFilters'
import {ENABLED_STATUS} from '@/constants/status'
import {usePermissionStore} from '@/stores/permissionStore'

const VALUE_TYPES = [
  { value: 'STRING', label: '字符串' },
  { value: 'NUMBER', label: '数字' },
  { value: 'BOOLEAN', label: '布尔' },
    {value: 'JSON', label: 'JSON'}
]

const GROUP_LABELS: Record<string, string> = {
    default: '默认分组',
  platform: '平台信息',
  business: '业务设置',
  security: '安全设置',
  search: '搜索',
  site: '站点',
    upload: '上传'
}

const GROUP_ORDER = ['platform', 'business', 'search', 'security', 'site', 'upload']

function groupTitle(code: string) {
    return GROUP_LABELS[code] || code
}

function isHighRisk(cfg: SysConfig) {
  if (cfg.sensitive) {
      return true
  }
    const key = (cfg.configKey || '').toLowerCase()
    const group = (cfg.groupCode || '').toLowerCase()
    return group.includes('security') || key.includes('password') || key.includes('secret') || key.includes('token')
}

function normalizeValue(v: string | undefined) {
    return v ?? ''
}

/**
 * 基础设置：以列表维护平台、业务与安全配置；保存前摘要确认。
 */
export default function SystemConfigPage() {
    const [loading, setLoading] = useState(false)
    const [configs, setConfigs] = useState<SysConfig[]>([])
    const [originals, setOriginals] = useState<Record<string, string>>({})
    const [values, setValues] = useState<Record<string, string>>({})
    const [keyword, setKeyword] = useState('')
    const [group, setGroup] = useState<string>()
    const [status, setStatus] = useState<string>()
    const canCreate = usePermissionStore((s) => s.hasPermission('sys:config:create'))
    const canUpdate = usePermissionStore((s) => s.hasPermission('sys:config:update'))
    const canDelete = usePermissionStore((s) => s.hasPermission('sys:config:delete'))
    const [createOpen, setCreateOpen] = useState(false)
    const [summaryOpen, setSummaryOpen] = useState(false)
    const [form] = Form.useForm()
    const {submitting, run} = useSubmitting()

  const hydrate = useCallback((list: SysConfig[]) => {
      const nextOrig: Record<string, string> = {}
      const nextVals: Record<string, string> = {}
    for (const item of list) {
      // 敏感配置不回传明文：编辑区留空，表示“未改动则保留原值”
        const v = item.sensitive ? '' : normalizeValue(item.configValue)
        nextOrig[item.id] = v
        nextVals[item.id] = v
    }
      setConfigs(list)
      setOriginals(nextOrig)
      setValues(nextVals)
  }, [])

  const fetchData = useCallback(async () => {
      setLoading(true)
    try {
        const list = await sysConfigApi.list()
        hydrate(list)
    } catch (err) {
        hydrate([])
        notifyError(err, '加载失败')
    } finally {
        setLoading(false)
    }
  }, [hydrate])

  useEffect(() => {
      void fetchData()
  }, [fetchData])

  const dirtyIds = useMemo(() => {
    return configs
      .filter((c) => {
          const next = normalizeValue(values[c.id])
        if (c.sensitive) {
            return next !== ''
        }
          return next !== normalizeValue(originals[c.id])
      })
        .map((c) => c.id)
  }, [configs, values, originals])

    const dirtyCount = dirtyIds.length

  const changeItems: ChangeItem[] = useMemo(() => {
    return dirtyIds.map((id) => {
        const cfg = configs.find((c) => c.id === id)!
      return {
        label: cfg.name || cfg.configKey,
          from: cfg.sensitive ? (cfg.configured ? '已配置' : '未配置') : originals[id] || '—',
          to: cfg.sensitive ? '已修改（内容隐藏）' : values[id] || '—'
      }
    })
  }, [dirtyIds, configs, originals, values])

  const hasHighRiskChange = useMemo(() => {
    return dirtyIds.some((id) => {
        const cfg = configs.find((c) => c.id === id)
        return cfg ? isHighRisk(cfg) : false
    })
  }, [dirtyIds, configs])

  const sortedConfigs = useMemo(() => {
    return [...configs].sort((a, b) => {
        const ga = a.groupCode || 'default'
        const gb = b.groupCode || 'default'
        const ia = GROUP_ORDER.indexOf(ga)
        const ib = GROUP_ORDER.indexOf(gb)
        const groupCmp = ia >= 0 || ib >= 0 ? (ia >= 0 ? ia : 999) - (ib >= 0 ? ib : 999) : ga.localeCompare(gb)
        if (groupCmp !== 0) return groupCmp
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.configKey.localeCompare(b.configKey)
    })
  }, [configs])

    // 仅过滤展示行，跨分组的变更仍参与同一次保存确认。
    const filtered = sortedConfigs.filter(
        (c) =>
            (!group || (c.groupCode || 'default') === group) &&
            (!status || c.status === status) &&
            [c.name, c.configKey, c.description].some((v) => v?.toLowerCase().includes(keyword.toLowerCase()))
    )

  const setValue = (id: string, next: string) => {
      setValues((prev) => ({...prev, [id]: next}))
  }

  const restoreOne = (id: string) => {
      setValues((prev) => ({...prev, [id]: originals[id] ?? ''}))
  }

  const openCreate = () => {
      form.resetFields()
    form.setFieldsValue({
      valueType: 'STRING',
      groupCode: 'platform',
      status: 'ENABLED',
      sortOrder: 0,
        sensitive: false
    })
      setCreateOpen(true)
  }

  const handleCreate = () =>
    run(async () => {
        const raw = await form.validateFields().catch(() => null)
        if (!raw) return
      try {
          const created = await sysConfigApi.create({
          configKey: raw.configKey as string,
          configValue: raw.configValue as string | undefined,
          sensitive: Boolean(raw.sensitive),
          valueType: raw.valueType as string,
          groupCode: raw.groupCode as string,
          name: raw.name as string,
          description: raw.description as string | undefined,
          status: raw.status as string,
              sortOrder: raw.sortOrder as number | undefined
          })
          message.success('配置已创建')
          setCreateOpen(false)
          const initial = created.sensitive ? '' : normalizeValue(created.configValue)
          setConfigs((previous) => [...previous, created])
          setValues((previous) => ({...previous, [created.id]: initial}))
          setOriginals((previous) => ({...previous, [created.id]: initial}))
      } catch (err) {
          notifyError(err, '创建失败')
      }
    })

  const handleDelete = (id: string) =>
    run(async () => {
      try {
          await sysConfigApi.remove(id)
          message.success('已删除')
          setConfigs((previous) => previous.filter((c) => c.id !== id))
      } catch (err) {
          notifyError(err, '删除失败')
      }
    })

  const requestSave = () => {
    if (!dirtyCount) {
        message.info('没有需要保存的变更')
        return
    }
      setSummaryOpen(true)
  }

  const confirmSave = () =>
    run(async () => {
      try {
        for (const id of dirtyIds) {
            const cfg = configs.find((c) => c.id === id)
            if (!cfg) continue
          await sysConfigApi.update(id, {
            configKey: cfg.configKey,
            // 敏感项留空表示保留原值
            configValue: cfg.sensitive && !normalizeValue(values[id]) ? undefined : values[id],
            sensitive: cfg.sensitive,
            valueType: cfg.valueType,
            groupCode: cfg.groupCode,
            name: cfg.name,
            description: cfg.description,
            status: cfg.status,
              sortOrder: cfg.sortOrder
          })
        }
          message.success(`已保存 ${dirtyIds.length} 项配置`)
          setSummaryOpen(false)
          await fetchData()
      } catch (err) {
          notifyError(err, '保存失败')
      }
    })

  const renderEditor = (cfg: SysConfig) => {
      const value = values[cfg.id] ?? ''
      const type = (cfg.valueType || 'STRING').toUpperCase()
    if (cfg.sensitive) {
      return (
        <Input.Password
          value={value}
          onChange={(e) => setValue(cfg.id, e.target.value)}
          placeholder={cfg.configured ? '已配置，留空保留原值' : '未配置'}
          autoComplete="new-password"
        />
      )
    }
    if (type === 'BOOLEAN') {
      return (
        <Switch
          checked={value === 'true' || value === '1'}
          onChange={(checked) => setValue(cfg.id, checked ? 'true' : 'false')}
        />
      )
    }
    if (type === 'NUMBER') {
      return (
        <InputNumber
          style={{ width: '100%', maxWidth: 220 }}
          value={value === '' ? null : Number(value)}
          onChange={(n) => setValue(cfg.id, n == null ? '' : String(n))}
        />
      )
    }
    if (type === 'JSON') {
      return (
          <Input.TextArea rows={3} value={value} onChange={(e) => setValue(cfg.id, e.target.value)} placeholder="JSON"/>
      )
    }
      return <Input value={value} onChange={(e) => setValue(cfg.id, e.target.value)} placeholder={cfg.configKey}/>
  }

  const columns: ColumnsType<SysConfig> = [
    {
        title: '配置项',
        sorter: (a, b) => a.configKey.localeCompare(b.configKey),
      dataIndex: 'name',
      width: 180,
      render: (name: string, row) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>
            {name || row.configKey}
            {dirtyIds.includes(row.id) ? (
              <Tag color="warning" style={{ marginLeft: 8 }}>
                已修改
              </Tag>
            ) : null}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {row.configKey}
          </Typography.Text>
        </Space>
      )
    },
    {
      title: '分组',
      dataIndex: 'groupCode',
      width: 120,
        render: (code: string) => groupTitle(code || 'default')
    },
    {
      title: '类型',
      dataIndex: 'valueType',
      width: 90,
        render: (t: string) => VALUE_TYPES.find((item) => item.value === t)?.label || t || '字符串'
    },
    {
        title: '当前值',
      key: 'value',
        render: (_, row) =>
            canUpdate ? renderEditor(row) : row.sensitive ? (row.configured ? '已配置' : '未配置') : row.configValue || '—'
    },
      {title: '状态', dataIndex: 'status', width: 90, render: (v) => <StatusBadge code={v} map={ENABLED_STATUS}/>},
    {
      title: '说明',
      dataIndex: 'description',
      ellipsis: true,
      width: 180,
        render: (v?: string) => v || '—'
    },
    {
      title: '操作',
      key: 'action',
      width: 140,
      fixed: 'right',
      render: (_, row) => {
          const dirty = dirtyIds.includes(row.id)
        return (
          <Space>
              {canUpdate && (
                  <Button type="link" size="small" disabled={!dirty} onClick={() => restoreOne(row.id)}>
                      恢复
                  </Button>
              )}
              {canDelete && (
                  <Popconfirm
                      title={dirty ? '该配置有未保存修改，确认删除？' : '确认删除该配置？'}
                      onConfirm={() => void handleDelete(row.id)}
                  >
                      <Button type="link" size="small" danger>
                          删除
                      </Button>
                  </Popconfirm>
              )}
          </Space>
        )
      }
    }
  ]

  return (
    <div className="ck-page">
      <PageHeader
          title="系统配置"
          description={dirtyCount ? '保存将包含其他筛选条件下的修改。保存或恢复变更后可刷新列表。' : undefined}
        extra={
            <Space wrap>
                {!!dirtyCount && <Button onClick={() => setValues({...originals})}>全部恢复</Button>}
                {canCreate && <Button onClick={openCreate}>新增配置</Button>}
                {canUpdate && (
                    <Button type="primary" disabled={!dirtyCount} onClick={requestSave}>
                        保存变更{dirtyCount ? ` (${dirtyCount})` : ''}
                    </Button>
                )}
          </Space>
        }
      />

        <Card>
        <Table<SysConfig>
            toolbar={
                <ListFilters
                    keyword={keyword}
                    onKeyword={setKeyword}
                    placeholder="搜索配置键、名称或说明"
                    statuses={ENABLED_STATUS}
                    status={status}
                    onStatus={setStatus}
                    refreshDisabled={!!dirtyCount}
                    loading={loading}
                    refresh={fetchData}
                    onReset={() => {
                        setKeyword('')
                        setStatus(undefined)
                        setGroup(undefined)
                    }}
                >
                    <Select
                        allowClear
                        aria-label="配置分组"
                        value={group}
                        onChange={setGroup}
                        placeholder="全部分组"
                        options={[...new Set(sortedConfigs.map((c) => c.groupCode || 'default'))].map((value) => ({
                            value,
                            label: groupTitle(value)
                        }))}
                    />
                </ListFilters>
            }
          rowKey="id"
          size="middle"
          loading={loading}
          columns={columns}
            dataSource={filtered}
            scroll={{x: 1080}}
        />
        </Card>

      <ChangeSummaryModal
        open={summaryOpen}
        title={hasHighRiskChange ? '确认高风险配置变更' : '确认保存配置变更'}
        items={changeItems}
        danger={hasHighRiskChange}
        confirmLoading={submitting}
        onOk={() => void confirmSave()}
        onCancel={() => setSummaryOpen(false)}
      />

        <FormDrawer
            width={620}
            columns={2}
        title="新增配置"
            open={createOpen && canCreate}
        form={form}
            onSave={async () => {
                await handleCreate()
            }}
            onClose={() => setCreateOpen(false)}
      >
        <FormItem name="configKey" label="配置键" rules={[{ required: true }]}>
          <Input placeholder="如：site.name" />
        </FormItem>
        <FormItem name="name" label="名称" rules={[{ required: true }]}>
          <Input />
        </FormItem>
        <FormItem name="valueType" label="值类型" rules={[{ required: true }]}>
          <Select options={VALUE_TYPES} />
        </FormItem>
        <FormItem name="groupCode" label="分组" rules={[{ required: true }]}>
          <Input placeholder="platform / business / security" />
        </FormItem>
        <FormItem name="status" label="状态" rules={[{ required: true }]}>
          <Select
            options={[
              { value: 'ENABLED', label: '启用' },
                {value: 'DISABLED', label: '禁用'}
            ]}
          />
        </FormItem>
        <FormItem name="sortOrder" label="排序">
          <InputNumber style={{ width: '100%' }} min={0} />
        </FormItem>
        <FormItem name="sensitive" label="敏感配置" valuePropName="checked">
          <Switch />
        </FormItem>
        <FormItem name="configValue" label="配置值" full>
          <Input.TextArea rows={3} />
        </FormItem>
        <FormItem name="description" label="说明" full>
          <Input.TextArea rows={2} />
        </FormItem>
        </FormDrawer>
    </div>
  )
}
