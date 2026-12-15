import type { Ingredient, IngredientIndex } from '../model'

export type Branch = { slug: string, name: string }
export type Buyer = { cif: string, name: string, locations: Branch[] }
export type SplitLine = {
  index: number
  name: string
  unit: Ingredient['unit'] | ''
  quantity: string
  price: string
  shares: Record<string, string>
}
export type AllocationProps = {
  company: Buyer
  slug: string
  lines: SplitLine[]
  change: (lines: SplitLine[]) => void
}

export type DeliveryLine = {
  line: number
  name: string
  unit: Ingredient['unit']
  unit_bani: number
  quantity: number
  received: number
}
export type Delivery = {
  id: string
  bill_id: string
  slug: string
  venue: string
  supplier: string
  number: string
  issued_on: string
  message_id: string | null
  lines: DeliveryLine[]
  receipts: { created_at: string, lines: {line: number, quantity: number}[] }[]
}
export type Arrival = { line: number, ingredient_id: string, quantity: number }
export type DeliveriesProps = {
  slug: string
  deliveries: Delivery[]
  ingredients: IngredientIndex
  openId?: string
  onClose: () => void
  onCreate: (name: string, unit: Ingredient['unit']) => Promise<Ingredient>
  onConfirm: (id: string, lines: Arrival[], requestId: string) => Promise<void>
}
