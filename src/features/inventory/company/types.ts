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
  unit_bani?: number
  quantity: number
  received: number
  remaining?: number
  closed?: number
  original_quantity?: number
  transferred?: number
}
export type BillPart = { line: number, quantity: number }
export type ReceiptPart = BillPart & {
  ingredient_id: string, store_id?: string, store_name?: string, unit: Ingredient['unit'], unit_bani?: number, lot?: string, expires_on?: string, returned: number
}
export type BillReceipt = { id: string, number: string, received_on: string, created_at: string, lines: ReceiptPart[] }
export type Permissions = { receive: boolean, transfer: boolean, supply: boolean, costs: boolean, finance: boolean }
export type ResolutionKind = 'missing' | 'damaged' | 'refused'
export type Resolution = BillPart & { kind: ResolutionKind, reason: string }
export type ReceiptDocument = {
  id: string, number: string, received_on: string, created_at: string, venue: string,
  company?: { name: string, cif: string }, supplier: string, supplier_cif?: string, invoice_number: string,
  issued_on: string, lines: (ReceiptPart & { name: string })[], total_bani?: number
}
export type Delivery = {
  id: string
  bill_id: string
  slug: string
  venue: string
  supplier: string
  supplier_cif?: string
  number: string
  issued_on: string
  message_id: string | null
  lines: DeliveryLine[]
  receipts: BillReceipt[]
  resolutions?: { id: string, created_at: string, lines: (BillPart & { kind: ResolutionKind | 'closed', reason: string })[] }[]
  transfers?: { id: string, reason: string, created_at: string, from_slug: string, to_slug: string, lines: BillPart[] }[]
  returns?: { id: string, receipt_id: string, reason: string, created_at: string, lines: BillPart[] }[]
  storno?: { reference: string, amount_bani: number, created_at: string, lines: BillPart[] }[]
  bill_lines?: (BillPart & { name: string, unit: Ingredient['unit'], unit_bani: number })[]
}
export type Arrival = { line: number, ingredient_id: string, quantity: number, store_id?: string, lot?: string, expires_on?: string }
export type DeliveriesProps = {
  slug: string
  deliveries: Delivery[]
  ingredients: IngredientIndex
  locations: Branch[]
  owner: boolean
  canReceive: boolean
  canViewCosts: boolean
  permissions: Permissions
  openId?: string
  onClose: () => void
  onCreate: (name: string, unit: Ingredient['unit']) => Promise<Ingredient>
  onSaved: (message: string) => void
}

export type ReceivingStore = { id: string, name: string, kind: 'kitchen' | 'bar' | 'central' }
export type Placement = { store_id?: string, lot?: string, expires_on?: string }
