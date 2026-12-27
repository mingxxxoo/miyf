import { http } from '@kit.NetworkKit'
import { authentication } from '@kit.AccountKit'
import { common } from '@kit.AbilityKit'
import { util } from '@kit.ArkTS'

const ORIGIN = 'https://www.miyf.cn'

interface Result<T> {
  code: number
  message?: string
  data: T
}

interface Login {
  token: string
}

interface Page<T> {
  records?: T[]
  list?: T[]
  total?: number
}

export interface Profile {
  nickname?: string
  activeRole?: string
  diner?: boolean
  chef?: boolean
}

export interface Binding {
  id: string
  kitchenName?: string
  dinerNickname?: string
  status: string
  rejectReason?: string
}

export interface Kitchen {
  name: string
  intro?: string
  coverImage?: string
  status?: string
}

export interface Invite {
  code: string
}

export interface Dish {
  id: string
  name: string
  description?: string
  subtitle?: string
  categoryName?: string
  coverImage?: string
  coverUrl?: string
  status?: string
  stockType?: string
  stock?: number
  auditStatus?: string
}

export interface OrderItem {
  dishName: string
  dishId: string
  quantity: number
  commented?: boolean
}

export interface Order {
  id: string
  orderNo: string
  status: string
  userNickname?: string
  mealDate?: string
  mealTime?: string
  guestCount?: number
  remark?: string
  items?: OrderItem[]
}

export interface Sample {
  id: string
  metricCode: string
  valueNum: number
  unit?: string
  measuredTime: string
}

interface Step {
  content?: string
  description?: string
}

interface Ingredient {
  name: string
  amount?: string
}

export interface Recipe {
  ingredients?: Ingredient[]
  seasonings?: Ingredient[]
  steps?: Step[]
  tips?: string
}

export function recipeText(recipe?: Recipe): string {
  if (!recipe) return ''
  const ingredients = (recipe.ingredients || []).concat(recipe.seasonings || [])
  const materials = ingredients.map(item => item.name + ' ' + (item.amount || '')).join('、')
  const steps = (recipe.steps || []).map((step: Step, index: number) =>
    (index + 1) + '. ' + (step.description || step.content || '')).join('\n')
  return [materials, steps, recipe.tips || ''].filter((line: string) => line.length > 0).join('\n\n')
}

interface Draft {
  name: string
  description?: string
  recipe?: Recipe
}

export interface Extraction {
  dishes: Draft[]
  rejectReason?: string
}

export function imageUrl(dish: Dish): string {
  const path = (dish.coverImage || dish.coverUrl || '').trim()
  const resource = path.match(/^(?:https?:\/\/[^/?#]+)?(?:\/media)?(\/r\/\d+)(?:\.(?:jpe?g|png|gif|webp|bmp|svg))?([?#].*)?$/i)
  if (resource) return ORIGIN + resource[1] + (resource[2] || '')
  if (path.startsWith('/') && !path.startsWith('//')) return ORIGIN + path
  return path.startsWith('https://') ? path : ''
}

export class Service {
  private token: string = ''

  clear(): void {
    this.token = ''
  }

  async login(context: common.UIAbilityContext): Promise<void> {
    const request = new authentication.HuaweiIDProvider().createAuthorizationWithHuaweiIDRequest()
    request.state = util.generateRandomUUID()
    request.scopes = ['openid']
    request.permissions = ['serviceauthcode']
    request.forceAuthorization = true
    const controller = new authentication.AuthenticationController(context)
    const response = await controller.executeRequest(request) as authentication.AuthorizationWithHuaweiIDResponse
    const authorizationCode = response.data?.authorizationCode
    if (!authorizationCode || response.state !== request.state) throw new Error('华为账号授权未完成')
    const body: Record<string, string> = { authorizationCode: authorizationCode }
    const session = await this.request<Login>('/auth/huawei-login', http.RequestMethod.POST, body)
    if (!session?.token) throw new Error('未取得登录凭证')
    this.token = session.token
  }

  async request<T>(path: string, method: http.RequestMethod = http.RequestMethod.GET,
    body?: Object): Promise<T> {
    const client = http.createHttp()
    const header: Record<string, string> = { 'Content-Type': 'application/json' }
    if (this.token) header['Authorization'] = 'Bearer ' + this.token
    try {
      const response = await client.request(ORIGIN + '/api' + path, {
        method: method,
        header: header,
        extraData: body ? JSON.stringify(body) : undefined,
        connectTimeout: 10000,
        readTimeout: 45000,
        usingCache: false,
        expectDataType: http.HttpDataType.STRING
      })
      if (response.responseCode === 401) throw new Error('请重新登录')
      const result = JSON.parse(response.result as string) as Result<T>
      if (result.code === 40100) throw new Error('请重新登录')
      if (response.responseCode < 200 || response.responseCode >= 300 || result.code !== 0) {
        throw new Error(result.message || '操作失败，请稍后重试')
      }
      return result.data
    } finally {
      client.destroy()
    }
  }

  async list<T>(path: string, page: number): Promise<T[]> {
    const query = (path.includes('?') ? '&' : '?') + 'page=' + page + '&rows=20'
    const data = await this.request<Page<T>>(path + query)
    if (Array.isArray(data)) return data as T[]
    return data?.records || data?.list || []
  }
}
