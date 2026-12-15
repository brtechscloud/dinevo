import { asLei } from '../menu/model'

export type Ingredient = {
  id: string
  name: string
  unit: 'kg' | 'l' | 'buc'
  stock: number
  minimum: number
  unit_bani: number | null
}
export type IngredientIndex = Map<string, Ingredient>
export type Part = { ingredient_id: string, quantity: number }
export type Line = Part & { unit_bani: number }
export type Dish = { id: string, name: string, category: string, price_bani: number, recipe: Part[] }
export type Purchase = {
  id: string
  supplier: string
  created_at: string
  status: 'open' | 'received' | 'cancelled'
  resolved_at: string | null
  lines: Line[]
}
export type Move = {
  id: string
  ingredient_id: string
  recorded_at: string
  reason: string
  delta: number
  balance: number
  unit_bani: number | null
}
export type Overview = { ingredients: Ingredient[], products: Dish[], purchases: Purchase[], moves: Move[] }
export type Editor =
  | { kind: 'new' }
  | { kind: 'count', ingredient: Ingredient }
  | { kind: 'recipe', product: Dish }
  | { kind: 'purchase' }
  | { kind: 'resolve', order: Purchase, receive: boolean }

const quantityFormat = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 3, useGrouping: false })
const dateFormat = new Intl.DateTimeFormat('ro-RO', { dateStyle: 'short', timeStyle: 'short' })
export const qty = (number: number) => quantityFormat.format(number)
export const date = (timestamp: string) => dateFormat.format(new Date(timestamp))
export const money = (bani: number | null) => bani === null ? 'Necunoscut' : asLei(bani) + ' lei'

// Sum in thousandths of a ban before rounding the portion, as in the order trigger.
export function totalCost(lines: Part[], ingredients: IngredientIndex): number | null {
  if (!lines.length) return null
  let total = 0n
  for (const line of lines) {
    const price = 'unit_bani' in line ? line.unit_bani : ingredients.get(line.ingredient_id)?.unit_bani
    if (typeof price !== 'number') return null
    total += BigInt(Math.round(line.quantity * 1000)) * BigInt(price)
  }
  return Number((total + 500n) / 1000n)
}

export function decimal(text: string, price = false) {
  const pattern = price ? /^\d{1,6}([.,]\d{1,2})?$/ : /^\d{1,6}([.,]\d{1,3})?$/
  if (!pattern.test(text.trim())) {
    throw new Error(price ? 'Prețul acceptă până la două zecimale.' : 'Cantitatea acceptă până la trei zecimale.')
  }
  const value = Number(text.trim().replace(',', '.'))
  return price ? Math.round(value * 100) : value
}
