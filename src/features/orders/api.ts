import { db } from '../../shared/api/supabase'
import {
  isRoute, isSubmission, isTicket, isVisitBill,
  type Method, type Route, type Station, type Status, type Submission, type Ticket, type VisitBill,
} from './model'

export async function pendingOrders(slug: string, signal: AbortSignal): Promise<Submission[]> {
  const { data, error } = await db.rpc('pending_orders', { venue_slug: slug }).abortSignal(signal)
  if (error || !Array.isArray(data) || !data.every(isSubmission) || data.some(order => order.status !== 'pending')) {
    throw new Error('Nu am putut citi comenzile de confirmat.')
  }
  return data.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
}

export async function decide(id: string, accept: boolean, reason: string) {
  const { error } = await db.rpc('decide_order', { order_id: id, accept, reason })
  if (error?.code === 'PT409') {
    throw new Error('Un produs este indisponibil. Verifică meniul și stocul sau explică motivul refuzului.')
  }
  if (error) failed(error.code, 'Comanda a fost deja procesată.', 'Introdu un motiv de refuz de maximum 200 de caractere.')
}

export async function kitchenOrders(slug: string, signal: AbortSignal): Promise<Ticket[]> {
  const { data, error } = await db.rpc('kitchen_orders', { venue_slug: slug }).abortSignal(signal)
  if (error || !Array.isArray(data) || !data.every(isTicket)) throw new Error('Nu am putut citi comenzile.')
  return data
}

export async function visitBill(id: string, signal: AbortSignal): Promise<VisitBill> {
  const { data, error } = await db.rpc('visit_bill', { visit_id: id }).abortSignal(signal)
  if (error || !isVisitBill(data)) throw new Error('Nu am putut încărca nota de plată.')
  return data
}

export async function routes(slug: string, signal: AbortSignal): Promise<Route[]> {
  const { data, error } = await db.rpc('order_options', { venue_slug: slug }).abortSignal(signal)
  if (error || !Array.isArray(data) || !data.every(isRoute)) throw new Error('Nu am putut citi opțiunile produselor.')
  return data
}

function failed(code: string, conflict: string, invalid: string) {
  if (code === '42501') throw new Error('Nu ai acces la această operațiune în localul ales.')
  if (code === '40001') throw new Error(conflict)
  if (code === '22023') throw new Error(invalid)
  throw new Error('Nu am putut confirma salvarea. Verifică datele actualizate înainte de a continua.')
}

export async function advance(itemId: string, next: Status) {
  const { error } = await db.rpc('advance_item', { item_id: itemId, next_status: next })
  if (error) failed(error.code, 'Produsul a fost actualizat între timp.', 'Verifică etapa curentă a produsului.')
}

type PaymentInput = { visit_id: string, method: Method, amount_bani: number, tip_bani: number, request_id: string }

export async function recordPayment(payment: PaymentInput) {
  const { error } = await db.rpc('record_payment', payment)
  if (error) failed(error.code, 'Nota s-a schimbat. Verifică soldul rămas.', 'Verifică suma și metoda de plată.')
}

export async function clearCart(visitId: string) {
  const { error } = await db.rpc('clear_visit_cart', { visit_id: visitId })
  if (error) failed(error.code, 'Coșul s-a modificat. Verifică produsele rămase.', 'Verifică dacă masa mai este ocupată.')
}

type OptionInput = { id?: string, name: string, price_bani: number }

export async function setRouting(productId: string, station: Station, modifiers: OptionInput[]) {
  const { error } = await db.rpc('set_routing', { product_id: productId, station_name: station, modifiers })
  if (error) failed(error.code, 'Produsul s-a schimbat. Verifică lista actualizată.', 'Verifică denumirile și prețurile opțiunilor.')
}
