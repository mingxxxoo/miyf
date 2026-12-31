import { type Key, type ReactNode, useEffect, useMemo, useState } from 'react'
import { Button, Checkbox, Input, Space, Typography } from '@/ui/controls'
import type { DataNode } from 'antd/es/tree'
import type { IamPermission } from '@/modules/iam/api'

const PRODUCT_LABEL: Record<string, string> = {
  kitchen: '厨房业务',
  health: '健康管理',
  basic: '基础框架',
  system: '基础框架',
  iam: '基础框架',
  platform: '平台'
}

export type PermissionCheckTreeProps = {
  value?: string[]
  onChange?: (ids: string[]) => void
  permissions: IamPermission[]
  /** 仅展示该产品域；不传则展示全部 */
  productFilter?: string
  height?: number
}

/**
 * 权限勾选树：产品 → 业务 → 接口，仅叶子（API）写入表单值。
 */
export default function PermissionCheckTree({
  value,
  onChange,
  permissions,
  productFilter,
  height = 360
}: PermissionCheckTreeProps) {
  const [keyword, setKeyword] = useState('')
  const [expandedKeys, setExpandedKeys] = useState<Key[]>([])

  const apiIdSet = useMemo(() => {
    const set = new Set<string>()
    for (const p of permissions) {
      if (isApiNode(p)) set.add(p.id)
    }
    return set
  }, [permissions])

  const scoped = useMemo(() => {
    if (!productFilter) return permissions
    const byId = new Map(permissions.map((p) => [p.id, p]))
    const keep = new Set<string>()
    for (const p of permissions) {
      const prod = resolveProduct(p, byId)
      if (!sameProductDomain(prod, productFilter)) continue
      keep.add(p.id)
      let pid = p.parentId
      while (pid && byId.has(pid)) {
        keep.add(pid)
        pid = byId.get(pid)?.parentId
      }
    }
    return permissions.filter((p) => keep.has(p.id))
  }, [permissions, productFilter])

  const visible = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return scoped
    const byId = new Map(scoped.map((p) => [p.id, p]))
    const keep = new Set<string>()
    for (const p of scoped) {
      if (
        !isApiNode(p) ||
        (!matches(p, q) &&
          !byId
            .get(p.parentId || '')
            ?.name.toLowerCase()
            .includes(q))
      )
        continue
      keep.add(p.id)
      let pid = p.parentId
      while (pid && byId.has(pid)) {
        keep.add(pid)
        pid = byId.get(pid)?.parentId
      }
    }
    return scoped.filter((p) => keep.has(p.id))
  }, [scoped, keyword])

  const treeData = useMemo(() => buildTree(visible), [visible])
  const allKeys = useMemo(() => collectKeys(treeData), [treeData])

  useEffect(() => {
    setExpandedKeys(allKeys)
  }, [allKeys])

  const checkedKeys = useMemo(() => (value ?? []).filter((id) => apiIdSet.has(id)), [value, apiIdSet])

  const checked = new Set(checkedKeys)
  const toggle = (ids: string[], selected: boolean) => {
    // 只改变当前可见分支，搜索外的授权仍在草稿中。
    const next = new Set(checked)
    ids.forEach((id) => (selected ? next.add(id) : next.delete(id)))
    onChange?.([...next])
  }
  const leaves = (node: DataNode): string[] => node.children?.flatMap(leaves) ?? [String(node.key)]
  const branch = (node: DataNode, product = false): ReactNode => {
    const ids = leaves(node)
    const count = ids.filter((id) => checked.has(id)).length
    const expanded = expandedKeys.includes(node.key)
    return (
      <div key={node.key} className={product ? 'grant-product' : 'grant-branch'}>
        <div className="grant-summary">
          <Checkbox
            disabled={!onChange}
            checked={count === ids.length}
            indeterminate={count > 0 && count < ids.length}
            aria-label={'选择 ' + String(node.key)}
            onChange={(e) => toggle(ids, e.target.checked)}
          />
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() =>
              setExpandedKeys(expanded ? expandedKeys.filter((k) => k !== node.key) : [...expandedKeys, node.key])
            }
          >
            {expanded ? '⌄' : '›'} {node.title as ReactNode}
          </button>
          <small>
            {count} / {ids.length}
          </small>
        </div>
        {expanded &&
          (product ? (
            node.children?.map((child) => branch(child))
          ) : (
            <div className="grant-options">
              {node.children?.map((leaf) => (
                <Checkbox
                  key={leaf.key}
                  disabled={!onChange}
                  checked={checked.has(String(leaf.key))}
                  onChange={(e) => toggle([String(leaf.key)], e.target.checked)}
                >
                  {leaf.title as ReactNode}
                </Checkbox>
              ))}
            </div>
          ))}
      </div>
    )
  }

  return (
    <div className="perm-check-tree">
      <div className="perm-check-tree__toolbar">
        <Input.Search
          allowClear
          placeholder="搜索权限名称或编码"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onSearch={setKeyword}
          style={{ flex: 1, minWidth: 160 }}
        />
        <Space size={4}>
          <Button type="link" size="small" onClick={() => setExpandedKeys(allKeys)}>
            展开
          </Button>
          <Button type="link" size="small" onClick={() => setExpandedKeys([])}>
            折叠
          </Button>
        </Space>
      </div>
      <div className="perm-check-tree__meta">
        <Typography.Text type="secondary">
          已选 {checkedKeys.length} 项接口权限
          {keyword.trim() && ' · 勾选父节点仅影响搜索结果'}
        </Typography.Text>
        {onChange && checkedKeys.length > 0 ? (
          <Button type="link" size="small" onClick={() => onChange?.([])}>
            清空
          </Button>
        ) : null}
      </div>
      <div className="perm-check-tree__body" style={{ maxHeight: height }}>
        {treeData.length === 0 ? (
          <Typography.Text type="secondary">暂无可选权限</Typography.Text>
        ) : (
          treeData.map((node) => branch(node, true))
        )}
      </div>
    </div>
  )
}

function isApiNode(p: IamPermission): boolean {
  return !p.nodeType || p.nodeType === 'API'
}

function normalizeProduct(product?: string) {
  if (!product) return 'system'
  const p = product.toLowerCase()
  if (p === 'iam') return 'basic'
  return p
}

/** basic / system / iam 同属基础框架域 */
function sameProductDomain(a?: string, b?: string) {
  const left = normalizeProduct(a)
  const right = normalizeProduct(b)
  if (left === right) return true
  const basicish = new Set(['basic', 'system'])
  return basicish.has(left) && basicish.has(right)
}

function resolveProduct(p: IamPermission, byId: Map<string, IamPermission>): string {
  if (p.product) return p.product
  let cur: IamPermission | undefined = p
  while (cur) {
    if (cur.product) return cur.product
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  return 'system'
}

function matches(p: IamPermission, q: string): boolean {
  return (
    p.code.toLowerCase().includes(q) ||
    (p.name || '').toLowerCase().includes(q) ||
    (p.treeName || '').toLowerCase().includes(q) ||
    (p.groupCode || '').toLowerCase().includes(q)
  )
}

function nodeTitle(p: IamPermission): ReactNode {
  return (
    <span className="perm-check-tree__api" title={p.code}>
      <span className="perm-check-tree__api-name">{p.name || p.code}</span>
    </span>
  )
}

function buildTree(list: IamPermission[]): DataNode[] {
  const byId = new Map(list.map((p) => [p.id, p]))
  const products = new Map<string, Map<string, IamPermission[]>>()
  for (const p of list) {
    if (!isApiNode(p)) continue
    const product = normalizeProduct(resolveProduct(p, byId))
    const key = product === 'system' ? 'basic' : product
    const module = byId.get(p.parentId || '')?.name || p.code.split(':')[1] || '其他'
    if (!products.has(key)) products.set(key, new Map())
    const modules = products.get(key)!
    if (!modules.has(module)) modules.set(module, [])
    modules.get(module)!.push(p)
  }
  return [...products].map(([product, modules]) => ({
    key: 'product:' + product,
    title: <span className="perm-check-tree__product">{PRODUCT_LABEL[product] || product}</span>,
    children: [...modules].map(([name, apis]) => ({
      key: `module:${product}:${name}`,
      title: <span className="perm-check-tree__biz">{name}</span>,
      children: apis
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name, 'zh'))
        .map((p) => ({ key: p.id, title: nodeTitle(p), isLeaf: true }))
    }))
  }))
}

function collectKeys(nodes: DataNode[]): Key[] {
  const keys: Key[] = []
  const walk = (arr: DataNode[]) => {
    for (const n of arr) {
      if (n.children?.length) keys.push(n.key)
      if (n.children?.length) walk(n.children as DataNode[])
    }
  }
  walk(nodes)
  return keys
}
