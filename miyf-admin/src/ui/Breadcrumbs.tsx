import { Breadcrumb } from 'antd'
import { Link, useLocation } from 'react-router-dom'

export const LABEL_MAP: Record<string, string> = {
  dashboard: '运营概览',
  kitchen: '厨房管理',
  bindings: '绑定关系',
  audits: '菜品审核',
  kitchens: '厨房列表',
  categories: '分类管理',
  dishes: '菜品管理',
  create: '新建',
  edit: '编辑',
  recipes: '菜谱管理',
  orders: '预约管理',
  comments: '评价管理',
  users: '用户管理',
  'operation-logs': '操作日志',
  health: '健康管理',
  overview: '概览',
  subjects: '健康对象',
  samples: '健康记录',
  providers: '数据来源',
  trends: '趋势分析',
  iam: '账号与权限',
  ingredients: '基础食材',
  system: '系统管理中心',
  roles: '角色管理',
  'role-auth': '角色授权',
  menus: '菜单管理',
  permissions: '权限管理',
  'perm-groups': '权限组',
  apps: '应用管理',
  config: '系统配置',
  dicts: '数据字典',
  notifications: '通知管理',
  jobs: '定时任务',
  monitor: '系统监控',
  'health-sync': '健康同步'
}

type BreadcrumbsProps = {
  /** 覆盖最后一段标题。 */
  currentLabel?: string
}

/** 根据路由自动生成面包屑。 */
export default function Breadcrumbs({ currentLabel }: BreadcrumbsProps) {
  const location = useLocation()
  const parts = location.pathname.split('/').filter(Boolean)

  if (parts.length === 0) {
    return null
  }

  const items = parts.map((part, index) => {
    const path = `/${parts.slice(0, index + 1).join('/')}`
    const isLast = index === parts.length - 1
    const isId = /^\d+$/.test(part) || part.length > 16
    let label = LABEL_MAP[part] || (isId ? '详情' : part)
    if (part === 'overview') label = parts[0] === 'health' ? '健康概览' : '系统概览'
    if (part === 'users' && parts[0] === 'system') label = '后台用户'
    if (isLast && currentLabel) label = currentLabel

    return {
      key: path,
      title:
        isLast || isId || part === 'kitchen' || part === 'health' ? (
          <span>{label}</span>
        ) : (
          <Link to={path}>{label}</Link>
        )
    }
  })

  if (parts[0] === 'dashboard') items.unshift({ key: 'home', title: <span>工作台</span> })
  return <Breadcrumb separator="›" items={items} className="app-breadcrumbs" />
}
