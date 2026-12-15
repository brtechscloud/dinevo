export type DeliveryLine = {
  product_id: string
  quantity: number
  unit_bani: number
  note?: string
}
export type Delivery = { source: string, reference: string, items: DeliveryLine[] }
export type ProductChoice = { id: string, name: string, price_bani: number }

export const zone = 'Europe/Bucharest'
export const clock = new Intl.DateTimeFormat('ro-RO', { timeZone: zone, hour: '2-digit', minute: '2-digit' })
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date())
export const states = {
  queued: 'În așteptare', preparing: 'În lucru', ready: 'Gata', served: 'Predată', closed: 'Închisă',
}

export function newLine(product: ProductChoice): DeliveryLine {
  return { product_id: product.id, quantity: 1, unit_bani: product.price_bani }
}

export function total(lines: DeliveryLine[]) {
  return lines.reduce((sum, line) => sum + line.quantity * line.unit_bani, 0)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isLine(line: unknown): line is DeliveryLine {
  return isObject(line) && Object.keys(line).every(key => ['product_id', 'quantity', 'unit_bani', 'note'].includes(key))
    && typeof line.product_id === 'string'
    && typeof line.quantity === 'number' && Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 99
    && typeof line.unit_bani === 'number' && Number.isInteger(line.unit_bani)
    && (line.note === undefined || (typeof line.note === 'string' && line.note.length <= 100))
}

function validField(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 40
}

export async function readDelivery(file: File, products: ProductChoice[]): Promise<Delivery> {
  if (file.size > 65536) throw new Error('Alege un fișier JSON de cel mult 64 KB.')
  const data: unknown = JSON.parse(await file.text())
  if (!isObject(data) || !Object.keys(data).every(key => ['source', 'reference', 'items'].includes(key))
    || !validField(data.source) || !validField(data.reference) || !Array.isArray(data.items)
    || !data.items.length || data.items.length > 20 || !data.items.every(isLine)) {
    throw new Error('Verifică formatul comenzii. Poți descărca un model din formular.')
  }
  for (const line of data.items) {
    const product = products.find(p => p.id === line.product_id)
    if (!product) throw new Error('Un produs lipsește din meniul disponibil. Verifică identificatorii din fișier.')
    if (product.price_bani !== line.unit_bani) throw new Error(`Prețul pentru ${product.name} diferă de cel din meniu.`)
  }
  return { source: data.source, reference: data.reference, items: data.items }
}

export function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
