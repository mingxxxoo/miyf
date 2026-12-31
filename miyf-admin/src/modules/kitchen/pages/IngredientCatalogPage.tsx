import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Alert,
  Button,
  Card,
  Form,
  Image,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Upload
} from '@/ui/controls'
import { get, post } from '@/api/http'
import { toResourceUrl } from '@/api/resourceUrl'
import { notifyError } from '@/api/errors'
import { PageHeader } from '@/ui'
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'

type Item = {
  id?: string
  iconKey: string
  name: string
  enabled: boolean
  category: string
  unit?: string
  processing?: string
  imagePath?: string
  sortOrder?: number
}
type Catalog = { icons: Item[]; defaults: Item[] }
const path = '/admin/ingredient-catalog'
const required = [{ required: true, whitespace: true, message: '请填写此项' }]

export default function IngredientCatalogPage() {
  const [catalog, setCatalog] = useState<Catalog>({ icons: [], defaults: [] })
  const { hash, pathname } = useLocation()
  const navigate = useNavigate()
  const icons = hash === '#icons'
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState<Item | null>()
  const [saving, setSaving] = useState(false)
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState<string>()
  const submitting = useRef(false)
  const [keyword, setKeyword] = useState('')
  const [form] = Form.useForm<Item>()
  const title = icons ? '食材图标' : '默认食材'
  const [category, setCategory] = useState<string>()
  const [status, setStatus] = useState<string>()
  const source = icons ? catalog.icons : catalog.defaults
  const reset = () => {
    setKeyword('')
    setCategory(undefined)
    setStatus(undefined)
  }
  useEffect(() => {
    setKeyword('')
    setCategory(undefined)
    setStatus(undefined)
    setEditing(undefined)
    setFile(undefined)
  }, [icons])
  const rows = source.filter(
    (row) =>
      (!category || row.category === category) &&
      (!status || row.enabled === (status === 'enabled')) &&
      [row.name, row.category, row.iconKey].some((value) => value.includes(keyword.trim()))
  )

  async function load() {
    setLoading(true)
    try {
      const result = await get<Catalog>(path)
      if (!Array.isArray(result?.icons) || !Array.isArray(result?.defaults)) {
        throw new Error('目录加载失败，请刷新重试')
      }
      setCatalog(result)
      setFailed(false)
    } catch (error) {
      setFailed(true)
      notifyError(error, '读取食材目录失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])
  useEffect(() => {
    if (!file) {
      setPreview(undefined)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function open(row: Item | null) {
    setEditing(row)
    setFile(undefined)
    form.resetFields()
    form.setFieldsValue(row || { enabled: true, sortOrder: 0, unit: '克' })
  }

  async function save(values: Item) {
    if (submitting.current) return
    submitting.current = true
    setSaving(true)
    try {
      if (icons) {
        if (!editing && !file) return void message.warning('请先选择 SVG 图标')
        const svg = await file?.text()
        await post(path + '/icons', { ...values, iconKey: editing?.iconKey, svg })
      } else {
        const { enabled, ...item } = values
        const query = '?enabled=' + enabled + (editing ? '&id=' + editing.id : '')
        await post(path + '/defaults' + query, item)
      }
      message.success('已保存')
      setEditing(undefined)
      await load()
    } catch (error) {
      notifyError(error, '保存失败')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        title="基础食材"
        extra={
          <Button type="primary" disabled={loading || failed} onClick={() => open(null)}>
            新增{title}
          </Button>
        }
      />
      <Card>
        <Tabs
          activeKey={icons ? 'icons' : 'defaults'}
          onChange={(key) => navigate({ pathname, hash: key === 'icons' ? '#icons' : '' }, { replace: true })}
          items={[
            { key: 'defaults', label: '默认食材 · ' + catalog.defaults.length },
            {
              key: 'icons',
              label: '食材图标 · ' + catalog.icons.length
            }
          ]}
        />
        <p>
          {icons
            ? '停用图标不影响已有食材，新增食材时不可选用。'
            : '新增或重新启用食材时，自动补到所有厨房。同名原料保持原样，停用不会删除已有食材。'}
        </p>
        {failed ? (
          <Alert
            type="error"
            message="目录加载失败"
            action={
              <Button onClick={load} loading={loading}>
                重新加载
              </Button>
            }
          />
        ) : (
          <Table<Item>
            key={title}
            loading={loading}
            dataSource={rows}
            rowKey={(row) => row.id || row.iconKey}
            excel={{
              title,
              filters: { keyword, category, status, icons },
              headers: icons
                ? ['图标', '图标名称', '分类', '组内排序', '状态']
                : ['食材名称', '分类', '常用单位', '食材图标', '备菜说明', '状态'],
              cells: (row) => [
                ...(icons
                  ? [row.iconKey, row.name, row.category, row.sortOrder ?? 0]
                  : [row.name, row.category, row.unit ?? '', row.iconKey, row.processing ?? '']),
                row.enabled ? '启用' : '停用'
              ]
            }}
            toolbar={
              <>
                <div className="catalog-filters">
                  <Input
                    allowClear
                    prefix={<SearchOutlined />}
                    placeholder="搜索名称、分类或图标"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                  <Select
                    allowClear
                    value={category}
                    placeholder="全部分类"
                    style={{ width: 140 }}
                    onChange={setCategory}
                    options={[...new Set(source.map((row) => row.category))].map((value) => ({
                      value,
                      label: value
                    }))}
                  />
                  <Select
                    allowClear
                    value={status}
                    placeholder="全部状态"
                    style={{ width: 120 }}
                    onChange={setStatus}
                    options={[
                      { value: 'enabled', label: '启用' },
                      { value: 'disabled', label: '停用' }
                    ]}
                  />
                  <Button onClick={reset}>重置</Button>
                </div>
                <Button
                  type="text"
                  title="刷新列表"
                  aria-label="刷新列表"
                  loading={loading}
                  icon={<ReloadOutlined />}
                  onClick={load}
                />
              </>
            }
            scroll={{ x: 720 }}
            columns={[
              ...(icons
                ? [
                    {
                      title: '图标',
                      width: 80,
                      align: 'center' as const,
                      render: (_: unknown, row: Item) => {
                        const image = toResourceUrl(row.imagePath)
                        return image ? (
                          <Image width={32} height={32} style={{ objectFit: 'contain' }} alt={row.name} src={image} />
                        ) : (
                          <span className="ck-muted">未上传</span>
                        )
                      }
                    }
                  ]
                : []),
              {
                title: icons ? '图标名称' : '食材名称',
                dataIndex: 'name',
                sorter: (a, b) => a.name.localeCompare(b.name)
              },
              {
                title: '分类',
                dataIndex: 'category',
                sorter: (a, b) => a.category.localeCompare(b.category)
              },
              ...(!icons
                ? [
                    { title: '常用单位', dataIndex: 'unit' },
                    {
                      title: '食材图标',
                      render: (_: unknown, row: Item) => {
                        const icon = catalog.icons.find((i) => i.iconKey === row.iconKey)
                        return (
                          <Space>
                            {icon?.imagePath && (
                              <Image
                                width={36}
                                height={36}
                                style={{ objectFit: 'contain' }}
                                src={icon.imagePath}
                                alt={icon.name}
                              />
                            )}
                            <Tag>{icon?.name || row.iconKey}</Tag>
                          </Space>
                        )
                      }
                    }
                  ]
                : []),
              ...(icons
                ? [{ title: '组内排序', dataIndex: 'sortOrder' }]
                : [{ title: '备菜说明', dataIndex: 'processing' }]),
              {
                title: '状态',
                dataIndex: 'enabled',
                render: (enabled) => <Tag color={enabled ? 'green' : 'default'}>{enabled ? '启用' : '停用'}</Tag>
              },
              {
                title: '操作',
                render: (_, row) => (
                  <Button type="link" onClick={() => open(row)}>
                    编辑
                  </Button>
                )
              }
            ]}
          />
        )}
      </Card>
      <Modal
        forceRender
        title={(editing ? '编辑' : '新增') + title}
        open={editing !== undefined}
        afterClose={() => setFile(undefined)}
        onCancel={() => !saving && setEditing(undefined)}
        onOk={() => form.submit()}
        confirmLoading={saving}
      >
        <Form form={form} layout="vertical" disabled={saving} onFinish={save}>
          <Form.Item name="name" label="名称" rules={required}>
            <Input maxLength={icons ? 32 : 64} />
          </Form.Item>
          {icons ? (
            <>
              <Form.Item
                label="SVG 图标"
                extra="仅支持 256 KB 以内的静态 SVG。请将文字转为路径，使用图形属性设置颜色。替换后会同步更新已有食材。"
              >
                <Space wrap>
                  {(preview || editing?.imagePath) && (
                    <Image
                      width={64}
                      height={64}
                      style={{ objectFit: 'contain' }}
                      src={preview || toResourceUrl(editing?.imagePath)}
                      alt="图标预览"
                    />
                  )}
                  <Upload
                    accept=".svg,image/svg+xml"
                    maxCount={1}
                    showUploadList={false}
                    beforeUpload={(next) => {
                      if (!/\.svg$/i.test(next.name) || !next.size || next.size > 256 * 1024) {
                        setFile(undefined)
                        message.warning('请选择 256 KB 以内的 SVG 文件')
                      } else setFile(next)
                      return false
                    }}
                  >
                    <Button>{editing?.imagePath ? '替换 SVG' : '选择 SVG'}</Button> {file?.name}
                  </Upload>
                  {editing?.imagePath?.endsWith('.svg') && (
                    <a href={toResourceUrl(editing.imagePath)} download={editing.name + '.svg'}>
                      下载原 SVG
                    </a>
                  )}
                </Space>
              </Form.Item>
              <Form.Item name="sortOrder" label="组内排序（数值越小越靠前）" rules={[{ required: true }]}>
                <InputNumber min={0} max={2147483647} precision={0} />
              </Form.Item>
            </>
          ) : (
            <>
              <Form.Item name="category" label="分类" rules={required}>
                <Input maxLength={24} />
              </Form.Item>
              <Form.Item name="unit" label="常用单位" rules={required}>
                <Input maxLength={16} />
              </Form.Item>
              <Form.Item name="iconKey" label="食材图标" rules={required}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  options={catalog.icons
                    .filter((i) => i.enabled || i.iconKey === editing?.iconKey)
                    .map((i) => ({
                      value: i.iconKey,
                      label: i.name + ' · ' + i.category + (i.enabled ? '' : '（停用）')
                    }))}
                />
              </Form.Item>
              <Form.Item name="processing" label="备菜说明">
                <Input.TextArea maxLength={200} showCount />
              </Form.Item>
            </>
          )}
          <Form.Item
            name="enabled"
            label="启用"
            valuePropName="checked"
            extra={icons ? '停用后不再供选择，历史记录仍可显示。' : '已启用的食材改名后按新名称补齐，原食材保留。'}
          >
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
