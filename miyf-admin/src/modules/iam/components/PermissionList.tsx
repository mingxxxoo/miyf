import {type ReactNode, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {ReloadOutlined} from '@ant-design/icons'
import {Button, Card, Input, Modal, Select, Space, Table, type TableProps, Tag, Typography} from '@/ui/controls'
import {PageHeader} from '@/ui'
import {notifyError} from '@/api/errors'
import {useAuthStore} from '@/stores/authStore'
import {syncAuthority} from '@/stores/syncAuthority'
import {
    type IamPermGroup,
    iamPermGroupApi,
    type IamPermission,
    iamPermissionApi,
    type IamRole,
    iamRoleApi
} from '../api'

export const domains = [
    {value: 'kitchen', label: '厨房业务'},
    {value: 'health', label: '健康管理'},
    {value: 'basic', label: '基础框架'}
]

export function domain(product?: string) {
    const key = product?.toLowerCase()
    return !key || key === 'system' || key === 'iam' ? 'basic' : key
}

export function domainLabel(product?: string) {
    return domains.find((d) => d.value === domain(product))?.label ?? product ?? '—'
}

export function confirmDiscard(dirty: boolean, close: () => void) {
    if (!dirty) return close()
    Modal.confirm({
        title: '放弃未保存的修改？',
        content: '关闭后将丢弃当前修改。',
        okText: '放弃修改',
        cancelText: '继续编辑',
        onOk: close
    })
}

export function usePermissionData() {
    const codes = useAuthStore((s) => s.permissions)
    const can = useCallback((code: string) => codes.includes('*') || codes.includes(code), [codes])
    const readGroups = can('iam:perm-group:list')
    const readApis = can('iam:permission:list')
    const readRoles = can('iam:role:list')
    const [permissions, setPermissions] = useState<IamPermission[]>([])
    const [groups, setGroups] = useState<IamPermGroup[]>([])
    const [roles, setRoles] = useState<IamRole[]>([])
    const [loading, setLoading] = useState(true)
    const [time, setTime] = useState('')
    const sequence = useRef(0)
    const reload = useCallback(
        async (refresh = false) => {
            const request = ++sequence.current
            setLoading(true)
            try {
                if (refresh) await syncAuthority()
                if (sequence.current !== request) return
                const [apis, list, refs] = await Promise.all([
                    readApis ? iamPermissionApi.list() : [],
                    readGroups ? iamPermGroupApi.list() : [],
                    readRoles ? iamRoleApi.list() : []
                ])
                if (sequence.current !== request) return
                setPermissions(apis)
                setGroups(list)
                setRoles(refs)
                setTime(new Date().toLocaleTimeString('zh-CN', {hour12: false}))
            } catch (error) {
                if (sequence.current !== request) return
                setTime('')
                setPermissions([])
                setGroups([])
                setRoles([])
                notifyError(error, '加载权限数据失败，请重试')
            } finally {
                if (sequence.current === request) setLoading(false)
            }
        },
        [readApis, readGroups, readRoles]
    )
    useEffect(() => {
        void reload()
        return () => {
            sequence.current += 1
        }
    }, [reload])
    const modules = useMemo(() => {
        const byId = new Map(permissions.map((p) => [p.id, p]))
        return new Map(
            permissions
                .filter((p) => p.nodeType === 'API')
                .map((p) => [p.id, byId.get(p.parentId || '')?.name || p.code.split(':')[1] || '其他'])
        )
    }, [permissions])
    return {permissions, groups, roles, modules, can, loading, reload, time, readApis, readGroups, readRoles}
}

interface Row {
    id: string
    name: string
    code: string
    product?: string
    modules: string[]
    sortOrder?: number
    description?: string
    count?: number
}

/** 两个权限列表共享筛选、排序、跨页选择和导出，选择始终以记录 ID 为准。 */
export default function PermissionList<T extends Row>({
                                                          data,
                                                          rows,
                                                          groups,
                                                          actions,
                                                          extra,
                                                          name
                                                      }: {
    data: ReturnType<typeof usePermissionData>
    rows: T[]
    groups?: boolean
    actions: (row: T) => ReactNode
    extra?: ReactNode
    name?: (row: T) => ReactNode
}) {
    const [query, setQuery] = useState('')
    const [product, setProduct] = useState<string>()
    const [module, setModule] = useState<string>()
    const [page, setPage] = useState(1)
    const [size, setSize] = useState(8)
    const resetPage = () => setPage(1)
    useEffect(resetPage, [data.time, data.loading])
    const title = groups ? '权限组' : '权限管理'
    const headers = groups
        ? ['权限组名称', '权限组编码', '大类', '小类', '权限数', '排序']
        : ['权限名称', '权限标识', '大类', '小类', '排序', '说明']
    const inDomain = rows.filter((r) => !product || product === domain(r.product))
    const modules = [...new Set(inDomain.flatMap((r) => r.modules))]
    const filtered = inDomain.filter(
        (r) =>
            (!module || r.modules.includes(module)) &&
            [r.name, r.code].some((value) => value.toLowerCase().includes(query.trim().toLowerCase()))
    )
    const cells = (r: T) => [
        r.name,
        r.code,
        domainLabel(r.product),
        r.modules.join('、') || '—',
        ...(groups ? [r.count ?? 0, r.sortOrder ?? 0] : [r.sortOrder ?? 0, r.description || '—'])
    ]
    const columns: TableProps<T>['columns'] = headers.map((title, i) => ({
        title,
        key: title,
        ellipsis: title === '说明' || title === '小类',
        width: title === '小类' ? 200 : undefined,
        render: (_, row) =>
            i === 0 && name ? (
                name(row)
            ) : i === 1 ? (
                <code className="iam-cell">{row.code}</code>
            ) : i === 3 && row.modules.length ? (
                <Space size={4} wrap>
                    {row.modules.map((m) => (
                        <Tag key={m} color={module === m ? 'processing' : undefined}>
                            {m}
                        </Tag>
                    ))}
                </Space>
            ) : (
                cells(row)[i]
            ),
        sorter: (a, b) => String(cells(a)[i]).localeCompare(String(cells(b)[i]), 'zh', {numeric: true})
    }))
    columns.push({title: '操作', key: 'actions', render: (_, row) => actions(row)})
    return (
        <div className="ck-page">
            <PageHeader
                title={title}
                extra={
                    <>
                        {data.time && (
                            <Typography.Text className="iam-cache" type="secondary">
                                {data.time} 已刷新
                            </Typography.Text>
                        )}
                        <Button loading={data.loading} icon={<ReloadOutlined/>} onClick={() => void data.reload(true)}>
                            刷新权限缓存
                        </Button>
                        {extra}
                    </>
                }
            />
            <Card>
                <Space className="list-toolbar" wrap>
                    <Input
                        allowClear
                        placeholder={`搜索${headers.slice(0, 2).join('、')}`}
                        value={query}
                        style={{width: 260}}
                        onChange={(e) => {
                            setQuery(e.target.value)
                            resetPage()
                        }}
                    />
                    <Select
                        allowClear
                        placeholder="全部大类"
                        style={{width: 140}}
                        options={domains}
                        value={product}
                        onChange={(v) => {
                            setProduct(v)
                            setModule(undefined)
                            resetPage()
                        }}
                    />
                    <Select
                        allowClear
                        showSearch
                        placeholder="全部小类"
                        style={{width: 180}}
                        value={module}
                        options={modules.map((value) => ({value, label: value}))}
                        onChange={(v) => {
                            setModule(v)
                            resetPage()
                        }}
                    />
                    <Button
                        onClick={() => {
                            setQuery('')
                            setProduct(undefined)
                            setModule(undefined)
                            resetPage()
                        }}
                    >
                        重置
                    </Button>
                    <Button title="刷新列表" aria-label="刷新列表" icon={<ReloadOutlined/>}
                            onClick={() => void data.reload()}/>
                </Space>
                <Table<T>
                    rowKey="id"
                    loading={data.loading}
                    columns={columns}
                    dataSource={filtered}
                    excel={{
                        title,
                        headers,
                        cells,
                        filters: {query, product, module, time: data.time, loading: data.loading}
                    }}
                    pagination={{
                        current: page,
                        pageSize: size,
                        onChange: (n, s) => {
                            setPage(n)
                            setSize(s)
                        }
                    }}
                />
            </Card>
        </div>
    )
}
