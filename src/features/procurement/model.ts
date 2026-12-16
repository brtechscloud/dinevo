export type Item = { id: string; name: string; unit: string; stock: number; minimum: number }
export type Supplier = {
  id: string
  name: string
  contact: string
  email: string
  terms: string
  active: boolean
  ingredients: string[]
}
export type Price = {
  ingredient_id: string
  unit_bani: number
  recorded_at: string
  reason: string
  supplier: string
}
export type Line = {
  ingredient_id: string
  quantity: number
  unit_bani: number | null
  remaining: number
}
export type Order = {
  id: string
  supplier: string
  status: 'open' | 'received' | 'cancelled'
  delivery_date: string | null
  delivery: string | null
  created_at: string
  lines: Line[]
}
export type Delivery = {
  id: string
  supplier: string
  number: string
  linkable: boolean
  lines: { ingredient_id: string; quantity: number }[]
}
export type Data = {
  location: string
  costs: boolean
  suppliers: Supplier[]
  ingredients: Item[]
  usage: { ingredient_id: string; quantity: number }[]
  prices: Price[]
  orders: Order[]
  deliveries: Delivery[]
}
export type Draft = { ingredient_id: string; quantity: string; price: string }

export const lei = (n: number) =>
  (n / 100).toLocaleString('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  })
export const number = (n: number) =>
  n.toLocaleString('ro-RO', { maximumFractionDigits: 3, useGrouping: false })
export const date = (d: string) => new Date(d).toLocaleDateString('ro-RO')
export const parse = (s: string, digits: number) => {
  if (!new RegExp('^\\d{1,6}([.,]\\d{1,' + digits + '})?$').test(s.trim()))
    throw new Error('Verifică numerele introduse.')
  return Number(s.trim().replace(',', '.'))
}
export const emptySupplier = (): Supplier => ({
  id: '',
  name: '',
  contact: '',
  email: '',
  terms: '',
  active: true,
  ingredients: [],
})
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' }).format(new Date())

export function incoming(data: Data, id: string) {
  // A linked delivery and its open purchase cover the same ingredient up to
  // the smaller quantity. Additional delivery lines remain independently visible.
  const deliveries = new Map(
    data.deliveries.map((d) => [
      d.id,
      d.lines.filter((l) => l.ingredient_id === id).reduce((n, l) => n + l.quantity, 0),
    ]),
  )
  let total = 0
  for (const order of data.orders) {
    const expected =
      order.status === 'open'
        ? order.lines.filter((l) => l.ingredient_id === id).reduce((n, l) => n + l.remaining, 0)
        : 0
    const delivery = order.delivery ? (deliveries.get(order.delivery) ?? 0) : 0
    total += Math.max(expected, delivery)
    if (order.delivery) deliveries.delete(order.delivery)
  }
  for (const quantity of deliveries.values()) total += quantity
  return total
}

export function suggestions(data: Data) {
  return data.ingredients
    .map((i) => {
      const usage = data.usage.find((u) => u.ingredient_id === i.id)?.quantity ?? 0
      const expected = incoming(data, i.id)
      const needed =
        Math.ceil(Math.max(0, i.minimum + (usage * 7) / 30 - i.stock - expected) * 1000) / 1000
      return { ...i, usage, expected, needed }
    })
    .filter((i) => i.needed > 0)
}
