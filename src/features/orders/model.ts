import { asLei } from '../menu/model'

export const stations = { kitchen: 'Bucătărie', bar: 'Bar' } as const
export const statusLabel = {
  queued: 'În așteptare', preparing: 'În pregătire', ready: 'Gata', served: 'Servit',
} as const
export const methods = { cash: 'Numerar', card: 'Card', room: 'În contul camerei' } as const

export type Station = keyof typeof stations
export type Status = keyof typeof statusLabel
export type Method = keyof typeof methods
export type Modifier = { id: string, name: string, price_bani: number }
export type Route = { id: string, name: string, station: Station, modifiers: Modifier[] }
export type Ticket = Route & {
  order_id: string
  visit_id: string
  point_label: string
  quantity: number
  unit_bani: number
  note: string
  status: Status
  created_at: string
  ready_at: string | null
  mine: boolean
}
type Payment = { id: string, amount_bani: number, tip_bani: number, method: Method, created_at: string }
export type Bill = { total_bani: number, paid_bani: number, due_bani: number, tip_bani: number, payments: Payment[] }
export type VisitBill = { items: Ticket[], bill: Bill, cart_count: number }

function record(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const money = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const timestamp = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v))

export function isModifier(v: unknown): v is Modifier {
  return record(v) && typeof v.id === 'string' && typeof v.name === 'string' && money(v.price_bani)
}

export function isRoute(v: unknown): v is Route {
  return record(v) && typeof v.id === 'string' && typeof v.name === 'string'
    && (v.station === 'kitchen' || v.station === 'bar') && Array.isArray(v.modifiers) && v.modifiers.every(isModifier)
}

export function isTicket(v: unknown): v is Ticket {
  return record(v) && typeof v.order_id === 'string' && typeof v.visit_id === 'string'
    && typeof v.point_label === 'string' && typeof v.quantity === 'number' && Number.isInteger(v.quantity)
    && v.quantity > 0 && money(v.unit_bani) && typeof v.note === 'string' && typeof v.mine === 'boolean'
    && typeof v.status === 'string' && Object.hasOwn(statusLabel, v.status)
    && timestamp(v.created_at) && (v.ready_at === null || timestamp(v.ready_at)) && isRoute(v)
}

function isPayment(v: unknown): v is Payment {
  return record(v) && typeof v.id === 'string' && money(v.amount_bani) && money(v.tip_bani)
    && typeof v.method === 'string' && Object.hasOwn(methods, v.method) && timestamp(v.created_at)
}

export function isBill(v: unknown): v is Bill {
  return record(v) && money(v.total_bani) && money(v.paid_bani) && money(v.due_bani)
    && money(v.tip_bani) && Array.isArray(v.payments) && v.payments.every(isPayment)
}

export function isVisitBill(v: unknown): v is VisitBill {
  return record(v) && isBill(v.bill) && Array.isArray(v.items) && v.items.every(isTicket) && money(v.cart_count)
}

export const lei = (bani: number) => asLei(bani) + '\u00a0lei'
export const clock = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' })

// Restaurant bills may exceed the four-digit limit of one product.
export function parseAmount(value: string) {
  const parts = /^(\d{1,8})(?:[,.](\d{1,2}))?$/.exec(value.trim())
  if (!parts) return null
  const bani = Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0'))
  return bani <= 2147483647 ? bani : null
}
