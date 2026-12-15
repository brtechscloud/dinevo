import { db } from '../../shared/api/supabase'
import {
  isBill, isModifier, isRoute, isSubmission, isTicket,
  type Bill, type Modifier, type Submission, type SubmittedItem, type Ticket,
} from '../orders/model'

export type CartItem = {
  id: string
  product_id: string | null
  name: string
  quantity: number
  unit_bani: number
  modifiers: Modifier[]
  note: string
  mine: boolean
  valid: boolean
}

export type GuestSubmission = Omit<Submission, 'items'> & {
  request_id: string | null
  mine: boolean
  items: (SubmittedItem & { mine: boolean })[]
}
export type Order = {
  visit_id: string, cart: CartItem[], items: Ticket[], bill: Bill, submissions: GuestSubmission[]
}
export type Selection = { product_id: string, quantity: number, modifier_ids: string[], note: string }
export type CartSnapshot = Pick<CartItem, 'id' | 'quantity'>[]

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isCartItem(value: unknown): value is CartItem {
  return isRecord(value) && typeof value.id === 'string'
    && (typeof value.product_id === 'string' || value.product_id === null)
    && typeof value.name === 'string' && typeof value.note === 'string'
    && Number.isInteger(value.quantity) && Number.isInteger(value.unit_bani)
    && typeof value.mine === 'boolean' && typeof value.valid === 'boolean'
    && Array.isArray(value.modifiers) && value.modifiers.every(isModifier)
}

function isGuestSubmission(value: unknown): value is GuestSubmission {
  return isRecord(value) && typeof value.mine === 'boolean'
    && (typeof value.request_id === 'string' || value.request_id === null)
    && isSubmission(value) && value.items.every(item => 'mine' in item && typeof item.mine === 'boolean')
}

function isOrder(value: unknown): value is Order {
  return isRecord(value) && typeof value.visit_id === 'string'
    && Array.isArray(value.cart) && value.cart.every(isCartItem)
    && Array.isArray(value.submissions) && value.submissions.every(isGuestSubmission)
    && Array.isArray(value.items) && value.items.every(isTicket) && isBill(value.bill)
}

export class ExpiredVisit extends Error {}

function check(error: { code: string } | null) {
  if (!error) return
  if (error.code === '42501') throw new ExpiredVisit()
  if (error.code === '40001') throw new Error('Coșul s-a schimbat. Verifică produsele și totalul.')
  if (error.code === 'PT409') throw new Error('Un produs nu mai este disponibil în cantitatea aleasă. Verifică meniul și coșul.')
  if (error.code === '22023') throw new Error('Verifică produsele, cantitățile și opțiunile alese.')
  throw new Error('Nu am primit confirmarea. Verifică starea coșului înainte de a reîncerca.')
}

export async function joinVisit(slug: string, pointId: string, pin: string, key: string) {
  const point = await db.rpc('service_point', { venue_slug: slug, point_id: pointId })
  if (point.error || !isRecord(point.data)) throw new Error('Nu am putut verifica locul de servire.')
  if (point.data.occupied === false) throw new Error('Cere personalului să deschidă sesiunea de servire.')
  const { data, error } = await db.rpc('join_visit', { point_id: pointId, access_pin: pin, guest_key: key })
  if (error) throw new Error('Nu am putut confirma participarea. Cere personalului codul curent.')
  if (!data) throw new Error('Verifică PIN-ul. După mai multe încercări, așteaptă un minut.')
}

export async function getOrder(key: string, signal: AbortSignal): Promise<Order> {
  const { data, error } = await db.rpc('guest_order_state', { guest_key: key }).abortSignal(signal)
  if (error?.code === '42501') throw new ExpiredVisit()
  if (error || !isOrder(data)) throw new Error('Nu am putut actualiza comanda.')
  return data
}

export async function getOptions(slug: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('order_options', { venue_slug: slug }).abortSignal(signal)
  const routes: unknown = data
  if (error || !Array.isArray(routes) || !routes.every(isRoute)) throw new Error('Opțiunile nu sunt disponibile.')
  return new Map(routes.map(row => [row.id, row.modifiers]))
}

export async function addItem(key: string, selection: Selection) {
  const { error } = await db.rpc('add_cart_item', { guest_key: key, ...selection })
  check(error)
}

export async function changeQuantity(key: string, itemId: string, quantity: number) {
  const { error } = await db.rpc('set_cart_quantity', { guest_key: key, item_id: itemId, quantity })
  check(error)
}

export async function placeOrder(key: string, shared: boolean, requestId: string, expected: CartSnapshot) {
  const { error } = await db.rpc('place_order', {
    guest_key: key, shared, request_id: requestId, expected_cart: expected,
  })
  check(error)
}
