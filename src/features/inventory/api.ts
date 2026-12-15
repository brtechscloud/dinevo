import { db } from '../../shared/api/supabase'
import type { Json } from '../../shared/api/database.types'
import type { Ingredient, Line, Overview, Part } from './model'

const failures: Record<string, string> = {
  '23505': 'Ingredientul există deja. Folosește o singură linie pentru fiecare ingredient.',
  '42501': 'Doar administratorul localului poate gestiona stocurile.',
  '40001': 'Stocul sau comanda s-a schimbat. Închide formularul și verifică datele actuale.',
  P0002: 'Produsul nu mai există. Reîncarcă lista.',
}

function check(error: { code: string } | null) {
  if (!error) return
  if (/^(22|23)/.test(error.code) && error.code !== '23505') {
    throw new Error('Verifică denumirile, cantitățile și prețurile introduse.')
  }
  throw new Error(failures[error.code] ?? 'Salvarea nu a fost confirmată. Verifică lista înainte să încerci din nou.')
}

function isOverview(value: Json): value is Overview {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Array.isArray(value.ingredients) && Array.isArray(value.products) &&
    Array.isArray(value.purchases) && Array.isArray(value.moves)
}

export async function overview(slug: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('stock_overview', { venue_slug: slug }).abortSignal(signal)
  if (error || !isOverview(data)) throw new Error('Nu am putut citi datele de gestiune.')
  return data
}

export async function addIngredient(slug: string, name: string, unit: string, stock: number,
  minimum: number, cost?: number) {
  const { error } = await db.rpc('add_ingredient', {
    venue_slug: slug, item_name: name, unit_code: unit, opening_qty: stock, min_qty: minimum,
    initial_unit_bani: cost,
  })
  check(error)
}

export async function countStock(slug: string, item: Ingredient, quantity: number, minimum: number, reason: string) {
  const { error } = await db.rpc('count_stock', {
    venue_slug: slug, ingredient_id: item.id, expected_stock: item.stock,
    counted_qty: quantity, min_qty: minimum, reason,
  })
  check(error)
}

export async function setRecipe(slug: string, id: string, lines: Part[]) {
  const { error } = await db.rpc('set_recipe', { venue_slug: slug, product_id: id, lines })
  check(error)
}

export async function purchase(slug: string, supplier: string, lines: Line[]) {
  const { error } = await db.rpc('create_purchase', { venue_slug: slug, supplier_name: supplier, lines })
  check(error)
}

export async function resolve(slug: string, id: string, receive: boolean) {
  const { error } = await db.rpc('resolve_purchase', { venue_slug: slug, purchase_id: id, receive })
  check(error)
}
