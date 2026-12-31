import { del, get, post, put } from '@/api/request'
import { asId } from '@/utils/id'

export interface IngredientInput {
  name: string
  iconKey?: string
  category: string
  unit: string
  processing: string
}

export interface Ingredient extends IngredientInput {
  id: string
  kitchenId: string
}

const path = '/api/my-kitchen/ingredients'

/** 列表页和选料弹层共用简短提示，避免展示原始服务端异常。 */
export function ingredientLoadHint(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  if (/Unauthorized|请先登录/.test(message)) return '请先登录'
  if (/403|无权|权限不足/.test(message)) return '当前账号没有读取权限'
  if (/404|接口不存在|No static resource/i.test(message)) return '原料库接口暂不可用'
  if (/timeout|超时|网络|域名|request:fail/i.test(message)) return '请检查网络连接'
  if (/500|系统繁忙|内部错误/.test(message)) return '服务繁忙，请稍后再试'
  if (error instanceof TypeError) return '原料列表格式异常'
  return '暂时无法读取原料库'
}

export async function fetchIngredients(): Promise<Ingredient[]> {
  const rows = await get<Ingredient[]>(path, undefined, { showError: false })
  return rows.map((row) => ({ ...row, id: asId(row.id), kitchenId: asId(row.kitchenId) }))
}

export function saveIngredient(item: IngredientInput, id?: string) {
  return id ? put<void>(`${path}/${id}`, { ...item }) : post<void>(path, { ...item })
}

export function deleteIngredient(id: string) {
  return del<void>(`${path}/${id}`)
}
