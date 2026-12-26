import {del, get, post, put} from '@/api/request'
import {asId} from '@/utils/id'

export interface IngredientInput {
  name: string
  category: string
  unit: string
  processing: string
}

export interface Ingredient extends IngredientInput {
  id: string
  kitchenId: string
}

const path = '/api/my-kitchen/ingredients'

export async function fetchIngredients(): Promise<Ingredient[]> {
  const rows = await get<Ingredient[]>(path, undefined, {showError: false})
  return rows.map(row => ({...row, id: asId(row.id), kitchenId: asId(row.kitchenId)}))
}

export function saveIngredient(item: IngredientInput, id?: string) {
  return id ? put<void>(`${path}/${id}`, {...item}) : post<void>(path, {...item})
}

export function deleteIngredient(id: string) {
  return del<void>(`${path}/${id}`)
}
