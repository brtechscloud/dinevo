import type { LotBalance, LotWorkspace } from '../../shared/api/lots'

export type LotStatus = 'expired' | 'soon' | 'valid' | 'undated' | 'empty'
export const statusLabels: Record<LotStatus, string> = {
  expired: 'Expirat · blocat', soon: 'Expiră curând', valid: 'În termen', undated: 'Dată necunoscută', empty: 'Fără stoc'
}

export function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000)
}

export function statusOf(balance: LotBalance, today: string): LotStatus {
  if (balance.quantity <= 0) return 'empty'
  if (!balance.expires_on) return 'undated'
  const days = daysUntil(balance.expires_on, today)
  if (days < 0) return 'expired'
  if (days <= 2) return 'soon'
  return 'valid'
}

export function fefo(a: LotBalance, b: LotBalance) {
  if (!a.expires_on && b.expires_on) return 1
  if (a.expires_on && !b.expires_on) return -1
  return (a.expires_on ?? '').localeCompare(b.expires_on ?? '')
    || (a.received_on ?? '').localeCompare(b.received_on ?? '')
    || a.lot_id.localeCompare(b.lot_id)
}

export function dateLabel(date: string | null | undefined) {
  return date ? date.slice(0, 10).split('-').reverse().join('.') : '—'
}

const timestampFormat = new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Bucharest'
})
export function timeLabel(date: string) {
  const value = new Date(date)
  return Number.isNaN(value.getTime()) ? '—' : timestampFormat.format(value)
}

const quantityFormat = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 3 })
export const quantityLabel = (quantity: number) => quantityFormat.format(quantity)
export const normalize = (text: string) => text.toLocaleLowerCase('ro').normalize('NFD').replace(/\p{M}/gu, '').trim()
export const lotName = (balance: LotBalance) => balance.lot_code || 'Lot fără cod'

export function lookup(data: LotWorkspace) {
  return {
    stores: new Map(data.stores.map(store => [store.id, store.name])),
    ingredients: new Map(data.ingredients.map(item => [item.id, item]))
  }
}
