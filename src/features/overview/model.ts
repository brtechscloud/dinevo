export type Unit = 'kg' | 'l' | 'buc'
export type Amount = string | null
export type Ingredient = { id: string; name: string; unit: Unit; stock: string }
export type StockRow = {
  store_id: string
  store: string
  kind: 'kitchen' | 'bar' | 'central' | 'transit'
  ingredient_id: string
  name: string
  grouping_name: string
  unit: Unit
  quantity: string
  expired_quantity: string
  expiring_quantity: string
  value_bani: Amount
}
export type Consumption = {
  ingredient_id: string
  name: string
  unit: Unit
  quantity: string
  value_bani: Amount
}
export type Loss = {
  id: string
  name: string
  unit: Unit
  quantity: string
  reason: string
  recorded_at: string
  value_bani: Amount
}
export type Metrics = {
  access: { stock: boolean; costs: boolean; finance: boolean }
  expiry: { expired_lots: number; expiring_lots: number } | null
  visits: number
  portions: number
  revenue_bani: Amount
  missing_cost_portions: number | null
  known_cost_bani: Amount
  known_margin_bani: Amount
  stock_value_bani: Amount
  consumption_value_bani: Amount
  loss_value_bani: Amount
  stock_rows: StockRow[] | null
  ingredients: Ingredient[] | null
  consumption: Consumption[] | null
  losses: Loss[] | null
}
export type Location = {
  id: string
  slug: string
  name: string
  company_id: string | null
  company_name: string | null
  metrics: Metrics
}
export type Overview = {
  starts_at: string
  companies: { id: string; name: string }[]
  locations: Location[]
}

const integer = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 })

export function money(value: Amount) {
  if (value === null) return 'Necunoscut'
  const amount = BigInt(value)
  const absolute = amount < 0n ? -amount : amount
  return `${amount < 0n ? '−' : ''}${integer.format(absolute / 100n)},${String(absolute % 100n).padStart(2, '0')} lei`
}

export function milli(value: string) {
  const negative = value.startsWith('-')
  const [whole, fraction = ''] = (negative ? value.slice(1) : value).split('.')
  const amount = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0').slice(0, 3))
  return negative ? -amount : amount
}

export function quantity(value: bigint) {
  const absolute = value < 0n ? -value : value
  const fraction = String(absolute % 1000n)
    .padStart(3, '0')
    .replace(/0+$/, '')
  return `${value < 0n ? '−' : ''}${integer.format(absolute / 1000n)}${fraction ? ',' + fraction : ''}`
}

export function sumAmounts(values: Amount[]): Amount {
  return values.some((value) => value === null)
    ? null
    : String(values.reduce<bigint>((sum, value) => sum + BigInt(value!), 0n))
}

export function groupedStock(locations: Location[]) {
  const groups = new Map<
    string,
    { name: string; unit: Unit; service: bigint; central: bigint; transit: bigint }
  >()
  for (const location of locations) {
    for (const row of location.metrics.stock_rows ?? []) {
      const key = row.grouping_name + '\u0000' + row.unit
      const group = groups.get(key) ?? {
        name: row.name,
        unit: row.unit,
        service: 0n,
        central: 0n,
        transit: 0n,
      }
      const category =
        row.kind === 'central' ? 'central' : row.kind === 'transit' ? 'transit' : 'service'
      group[category] += milli(row.quantity)
      groups.set(key, group)
    }
  }
  return [...groups.values()].sort(
    (a, b) => a.name.localeCompare(b.name, 'ro') || a.unit.localeCompare(b.unit),
  )
}
