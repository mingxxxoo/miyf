import {useEffect, useRef, useState} from 'react';
import {
    Alert,
    Button,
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
} from 'antd';
import {get, post} from '@/api/http';
import {uploadFile} from '@/api/upload';
import {notifyError} from '@/api/errors';
import {PageHeader} from '@/ui';

type Item = {
  id?: string;
  iconKey: string;
  name: string;
  enabled: boolean;
  category: string;
  unit?: string;
  processing?: string;
  imagePath?: string;
  sortOrder?: number;
};
type Catalog = { icons: Item[]; defaults: Item[] };
const path = '/admin/ingredient-catalog';
const required = [{ required: true, whitespace: true, message: '请填写此项' }];

export default function IngredientCatalogPage() {
  const [catalog, setCatalog] = useState<Catalog>({ icons: [], defaults: [] });
  const [icons, setIcons] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<Item | null>();
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const submitting = useRef(false);
  const [keyword, setKeyword] = useState('');
  const [form] = Form.useForm<Item>();
  const title = icons ? '食材图标' : '默认食材';
  const custom = !editing || !!editing.imagePath;
  const rows = (icons ? catalog.icons : catalog.defaults).filter(row =>
    [row.name, row.category, row.iconKey].some(value => value.includes(keyword.trim())));

  async function load() {
    setLoading(true);
    try {
      setCatalog(await get<Catalog>(path));
      setFailed(false);
    } catch (error) {
      setFailed(true);
      notifyError(error, '读取食材目录失败');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function open(row: Item | null) {
    setEditing(row);
    setFile(undefined);
    form.resetFields();
    form.setFieldsValue(row || { enabled: true, sortOrder: 0, unit: '克' });
  }

  async function save(values: Item) {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    try {
      if (icons) {
        let imagePath: string | undefined;
        if (file) {
          const result = await uploadFile(file, {
            appCode: 'kitchen', source: 'ingredient-icon', temp: false, accessPermission: 'PUBLIC',
          });
          imagePath = result.url.split('?')[0];
          if (!/^\/r\/\d+$/.test(imagePath)) throw new Error('未取得有效的图片地址');
        }
        if (!editing && !imagePath) return void message.warning('请先选择图片');
        await post(path + '/icons', { ...values, iconKey: editing?.iconKey, imagePath });
      } else {
        const { enabled, ...item } = values;
        const query = '?enabled=' + enabled + (editing ? '&id=' + editing.id : '');
        await post(path + '/defaults' + query, item);
      }
      message.success('已保存');
      setEditing(undefined);
      await load();
    } catch (error) {
      notifyError(error, '保存失败');
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return <>
    <PageHeader title="默认食材与图标" description="新增或重新启用食材时，自动补到所有厨房。同名原料保持原样，停用不会删除已有食材。" />
    <Tabs activeKey={icons ? 'icons' : 'defaults'} onChange={key => { setIcons(key === 'icons'); setKeyword(''); }}
      items={[{ key: 'defaults', label: '默认食材' }, { key: 'icons', label: '食材图标' }]} />
    <Space style={{ marginBottom: 16 }}>
      <Input.Search allowClear placeholder="搜索名称、分类或图标" value={keyword} onChange={e => setKeyword(e.target.value)} />
      <Button type="primary" disabled={loading || failed} onClick={() => open(null)}>新增{title}</Button>
      <Button loading={loading} onClick={load}>刷新</Button>
    </Space>
    {failed ? <Alert type="error" message="目录加载失败，请刷新重试" /> :
      <Table<Item> key={title} loading={loading} dataSource={rows} rowKey={row => row.id || row.iconKey}
        pagination={{ pageSize: 12, showSizeChanger: false }} scroll={{ x: 720 }}>
        <Table.Column<Item> title="图标" render={(_, row) => {
          const icon = catalog.icons.find(i => i.iconKey === row.iconKey);
          return icon?.imagePath ? <Image width={36} height={36} style={{ objectFit: 'contain' }} src={icon.imagePath} alt={icon.name} />
            : <Tag>{icons ? '内置 · ' + row.iconKey : icon?.name || row.iconKey}</Tag>;
        }} />
        <Table.Column title="名称" dataIndex="name" />
        <Table.Column title="分类" dataIndex="category" />
        {!icons && <Table.Column title="常用单位" dataIndex="unit" />}
        {!icons && <Table.Column title="备菜说明" dataIndex="processing" />}
        {icons && <Table.Column title="组内排序" dataIndex="sortOrder" />}
        <Table.Column title="状态" dataIndex="enabled" render={enabled =>
          <Tag color={enabled ? 'green' : 'default'}>{enabled ? '启用' : '停用'}</Tag>} />
        <Table.Column<Item> title="操作" render={(_, row) => <Button type="link" onClick={() => open(row)}>编辑</Button>} />
      </Table>}
    <Modal forceRender title={(editing ? '编辑' : '新增') + title} open={editing !== undefined}
      afterClose={() => setFile(undefined)}
      onCancel={() => !saving && setEditing(undefined)} onOk={() => form.submit()} confirmLoading={saving}>
      <Form form={form} layout="vertical" disabled={saving} onFinish={save}>
        <Form.Item name="name" label="名称" rules={required}><Input maxLength={icons ? 32 : 64} /></Form.Item>
        {icons ? <>
          {custom && <Form.Item label="图标图片" extra="PNG、JPG 或 WebP，最大 2 MB">
            {(preview || editing?.imagePath) && <Image width={64} height={64} style={{ objectFit: 'contain' }}
              src={preview || editing?.imagePath} alt="图标预览" />}
            <Upload accept="image/png,image/jpeg,image/webp" maxCount={1} showUploadList={false}
              beforeUpload={next => {
                if (!['image/png', 'image/jpeg', 'image/webp'].includes(next.type) || next.size > 2097152) {
                  setFile(undefined);
                  message.warning('请选择 2 MB 以内的 PNG、JPG 或 WebP 图片');
                } else setFile(next);
                return false;
              }}><Button>选择图片</Button> {file?.name}</Upload>
          </Form.Item>}
          <Form.Item name="sortOrder" label="组内排序（数值越小越靠前）" rules={[{ required: true }]}>
            <InputNumber min={0} max={2147483647} precision={0} />
          </Form.Item>
        </> : <>
          <Form.Item name="category" label="分类" rules={required}><Input maxLength={24} /></Form.Item>
          <Form.Item name="unit" label="常用单位" rules={required}><Input maxLength={16} /></Form.Item>
          <Form.Item name="iconKey" label="食材图标" rules={required}>
            <Select showSearch optionFilterProp="label" options={catalog.icons.filter(i => i.enabled || i.iconKey === editing?.iconKey)
              .map(i => ({ value: i.iconKey, label: i.name + ' · ' + i.category + (i.enabled ? '' : '（停用）') }))} />
          </Form.Item>
          <Form.Item name="processing" label="备菜说明"><Input.TextArea maxLength={200} showCount /></Form.Item>
        </>}
        <Form.Item name="enabled" label="启用" valuePropName="checked"
          extra={icons ? '停用后不再供选择，历史记录仍可显示。' : '已启用的食材改名后按新名称补齐，原食材保留。'}>
          <Switch />
        </Form.Item>
      </Form>
    </Modal>
  </>;
}
