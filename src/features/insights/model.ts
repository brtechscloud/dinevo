import type { Database, Json } from '../../shared/api/database.types'

type Functions = Database['public']['Functions']
export type Customer = Functions['customers']['Returns'][number]
type StaffTotals = { name: string, visits: number, guests: number, duration: number, paid: number | null, tips: number | null }
type ProductTotals = {
  name: string
  quantity: number
  revenue: number | null
  missing: number | null
  cost: number | null
  margin: number | null
  preparation: number | null
}
type Report = Omit<StaffTotals, 'name'> & { products: ProductTotals[], staff: StaffTotals[] }

function isObject(value: Json): value is Record<string, Json | undefined> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasNumbers(value: Record<string, Json | undefined>, fields: string[]) {
  return fields.every(field => Number.isSafeInteger(value[field]))
}

const totals = ['visits', 'guests', 'duration']

function nullableNumbers(value: Record<string, Json | undefined>, fields: string[]) {
  return fields.every(field => value[field] === null || Number.isSafeInteger(value[field]))
}

function isProduct(value: Json): value is ProductTotals {
  return isObject(value) && typeof value.name === 'string' && hasNumbers(value, ['quantity'])
    && nullableNumbers(value, ['revenue', 'missing', 'cost', 'margin', 'preparation'])
}

export function isReport(value: Json): value is Report {
  return isObject(value) && hasNumbers(value, totals) && nullableNumbers(value, ['paid', 'tips'])
    && Array.isArray(value.products) && value.products.every(isProduct)
    && Array.isArray(value.staff) && value.staff.every(row =>
      isObject(row) && typeof row.name === 'string' && hasNumbers(row, totals) && nullableNumbers(row, ['paid', 'tips']))
}

const money = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const calendar = new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Bucharest',
})

export function lei(bani: number | null) {
  return bani === null ? '—' : money.format(bani / 100) + '\u00a0lei'
}

export function dateTime(iso: string) {
  return calendar.format(new Date(iso))
}

export function duration(seconds: number | null) {
  if (seconds === null) return '—'
  if (seconds < 60) return seconds + '\u00a0s'
  const minutes = Math.round(seconds / 60)
  return minutes < 60 ? minutes + '\u00a0min' : Math.floor(minutes / 60) + '\u00a0h ' + minutes % 60 + '\u00a0min'
}

export function customerCode(customer: Customer) {
  return customer.ref.slice(0, 8).toUpperCase()
}

export function profitability(products: ProductTotals[]) {
  const missing = products.reduce((sum, item) => sum + (item.missing ?? 0), 0)
  const margin = products.some(item => item.margin !== null)
    ? products.reduce((sum, item) => sum + (item.margin ?? 0), 0) : null
  return { missing, margin }
}
