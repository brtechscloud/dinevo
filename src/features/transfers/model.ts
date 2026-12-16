export type Store = { id: string; venue_id: string; venue_name: string; name: string; kind: string }
export type Balance = {
  store_id: string
  ingredient_id: string
  name: string
  unit: string
  quantity: number
}
export type LotBalance = {
  store_id: string
  ingredient_id: string
  lot_id: string
  lot_code: string | null
  expires_on: string | null
  received_on: string | null
  quantity: number
  expired: boolean
}
export type TransferLot = {
  lot_id: string
  lot_code: string | null
  expires_on: string | null
  quantity: number
  legacy: boolean
}
export type Transfer = {
  id: string
  source_store: string
  destination_store: string
  source_venue: string
  destination_venue: string
  source_label: string
  destination_label: string
  status: string
  created_at: string
  reason: string | null
  can_reverse: boolean
  lines: { name: string; unit: string; quantity: number; lots: TransferLot[] }[]
  events: { event: string; recorded_at: string; actor_name: string; reason: string | null }[]
}
export type Workspace = {
  stores: Store[]
  balances: Balance[]
  lots: LotBalance[]
  transfers: Transfer[]
  can_create_store: boolean
}
export type Decision = { id: string; action: 'receive' | 'reject' | 'reverse' }
export type DraftLine = { ingredient: string; quantity: string; lot: string }
export const labels: Record<string, string> = {
  transit: 'În tranzit',
  received: 'Primit',
  rejected: 'Refuzat',
  reversed: 'Stornat',
  dispatched: 'Expediat',
}
export const format = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 3 })
export const date = (s: string) =>
  new Date(s).toLocaleString('ro-RO', { dateStyle: 'short', timeStyle: 'short' })
export const storeLabel = (s: Store) => s.venue_name + ' · ' + s.name
export function lotLabel(l: { lot_code: string | null; expires_on: string | null }) {
  const expiry = l.expires_on ? l.expires_on.split('-').reverse().join('.') : 'fără termen'
  return (l.lot_code ? 'Lot ' + l.lot_code : 'Fără cod de lot') + ' · ' + expiry
}
export function parseLines(lines: DraftLine[]) {
  if (
    !lines.length ||
    lines.some(
      (l) =>
        !l.ingredient ||
        !/^\d{1,6}([.,]\d{1,3})?$/.test(l.quantity.trim()) ||
        Number(l.quantity.replace(',', '.')) <= 0,
    )
  ) throw new Error('Alege ingrediente și cantități pozitive, cu maximum trei zecimale.')
  const groups = new Map<string, Set<string>>()
  for (const l of lines) {
    const lots = groups.get(l.ingredient) ?? new Set<string>()
    if (lots.has(l.lot) || (lots.size > 0 && (!l.lot || lots.has('')))) {
      throw new Error('Pentru același ingredient alege loturi distincte sau o singură alocare automată.')
    }
    lots.add(l.lot)
    groups.set(l.ingredient, lots)
  }
  return lines.map((l) => ({
    ingredient_id: l.ingredient,
    quantity: Number(l.quantity.replace(',', '.')),
    lot_id: l.lot || null,
  }))
}
export function isWorkspace(value: unknown): value is Workspace {
  const object = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
  const strings = (v: Record<string, unknown>, keys: string[]) =>
    keys.every((key) => typeof v[key] === 'string')
  const nullableText = (v: unknown) => v === null || typeof v === 'string'
  const numbers = (v: Record<string, unknown>, key: string) =>
    typeof v[key] === 'number' && Number.isFinite(v[key])
  const arrayOf = (v: unknown, check: (item: Record<string, unknown>) => boolean) =>
    Array.isArray(v) && v.every((item: unknown) => object(item) && check(item))
  const lot = (v: Record<string, unknown>) =>
    strings(v, ['lot_id']) && nullableText(v.lot_code) && nullableText(v.expires_on) && numbers(v, 'quantity')
  return object(value) && typeof value.can_create_store === 'boolean' &&
    arrayOf(value.stores, (s) => strings(s, ['id', 'venue_id', 'venue_name', 'name', 'kind'])) &&
    arrayOf(value.balances, (b) => strings(b, ['store_id', 'ingredient_id', 'name', 'unit']) && numbers(b, 'quantity')) &&
    arrayOf(value.lots, (l) => lot(l) && strings(l, ['store_id', 'ingredient_id']) &&
      nullableText(l.received_on) && typeof l.expired === 'boolean') &&
    arrayOf(value.transfers, (t) =>
      strings(t, ['id', 'source_store', 'destination_store', 'source_venue', 'destination_venue',
        'source_label', 'destination_label', 'status', 'created_at']) &&
      nullableText(t.reason) && typeof t.can_reverse === 'boolean' &&
      arrayOf(t.lines, (l) => strings(l, ['name', 'unit']) && numbers(l, 'quantity') &&
        arrayOf(l.lots, (x) => lot(x) && typeof x.legacy === 'boolean')) &&
      arrayOf(t.events, (e) => strings(e, ['event', 'recorded_at', 'actor_name']) && nullableText(e.reason)))
}
