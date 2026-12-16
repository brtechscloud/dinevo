import { db } from './supabase'

export type LotStore = { id: string, name: string, kind: string }
export type LotIngredient = { id: string, name: string, unit: 'kg' | 'l' | 'buc' }
export type LotBalance = {
  store_id: string
  ingredient_id: string
  lot_id: string
  quantity: number
  revision: number
  lot_code: string | null
  expires_on: string | null
  received_on: string | null
  unit_bani: number | null
  origin: string
  document: string | null
  supplier: string | null
}
export type LotMovement = {
  store_id: string
  ingredient_id: string
  lot_id: string
  kind: string
  ref: string | null
  delta: number
  balance: number
  reason: string
  recorded_at: string
  actor_name: string
}
export type LotTransit = {
  store_id: string, destination: string, ingredient_id: string, lot_id: string,
  quantity: number, ref: string | null, created_at: string
}
export type LotWorkspace = {
  today: string
  costs: boolean
  permissions?: { stock: boolean, loss: boolean }
  stores: LotStore[]
  ingredients: LotIngredient[]
  balances: LotBalance[]
  other_stores: { lot_id: string, store_id: string, label: string, quantity: number }[]
  movements: LotMovement[]
  transit?: LotTransit[]
}

export async function lotWorkspace(slug: string, signal: AbortSignal): Promise<LotWorkspace> {
  const { data, error } = await db.rpc('lot_workspace', { venue_slug: slug }).abortSignal(signal)
  if (error || !data || typeof data !== 'object' || Array.isArray(data) ||
    typeof data.today !== 'string' || !Array.isArray(data.stores) ||
    !Array.isArray(data.ingredients) || !Array.isArray(data.balances) || !Array.isArray(data.other_stores) || !Array.isArray(data.movements)) {
    throw new Error('Nu am putut încărca loturile acestei locații.')
  }
  return data as unknown as LotWorkspace
}
