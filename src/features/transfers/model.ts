export type Store = { id: string; venue_id: string; venue_name: string; name: string; kind: string }
export type Balance = {
  store_id: string
  ingredient_id: string
  name: string
  unit: string
  quantity: number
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
  lines: { name: string; unit: string; quantity: number }[]
  events: { event: string; recorded_at: string; actor_name: string; reason: string | null }[]
}
export type Workspace = {
  stores: Store[]
  balances: Balance[]
  transfers: Transfer[]
  can_create_store: boolean
}
export type Decision = { id: string; action: 'receive' | 'reject' | 'reverse' }
export type DraftLine = { ingredient: string; quantity: string }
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
export function parseLines(lines: DraftLine[]) {
  if (
    lines.some(
      (l) =>
        !l.ingredient ||
        !/^\d{1,6}([.,]\d{1,3})?$/.test(l.quantity.trim()) ||
        Number(l.quantity.replace(',', '.')) <= 0,
    ) ||
    new Set(lines.map((l) => l.ingredient)).size !== lines.length
  ) {
    throw new Error('Alege ingrediente distincte și cantități pozitive, cu maximum trei zecimale.')
  }
  return lines.map((l) => ({
    ingredient_id: l.ingredient,
    quantity: Number(l.quantity.replace(',', '.')),
  }))
}
