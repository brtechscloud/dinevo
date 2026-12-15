import { db } from '../../shared/api/supabase'
import { isReport, type Customer } from './model'

export async function listCustomers(slug: string, term: string, page: number, signal: AbortSignal) {
  const { data, error } = await db.rpc('customers', {
    venue_slug: slug, search_term: term, page_index: page,
  }).abortSignal(signal)
  if (error || !data) throw new Error('Lista de clienți nu a putut fi actualizată.')
  return data
}

export async function orderHistory(slug: string, ref: string, page: number, signal: AbortSignal) {
  const { data, error } = await db.rpc('customer_history', {
    venue_slug: slug, customer_ref: ref, page_index: page,
  }).abortSignal(signal)
  if (error || !data) throw new Error('Istoricul comenzilor nu a putut fi încărcat.')
  return data
}

export async function saveCustomer(slug: string, customer: Customer, nickname: string, notes: string, points: number) {
  const { error } = await db.rpc('save_customer', {
    venue_slug: slug, customer_ref: customer.ref, display_name: nickname, notes,
    spend_points: points, expected_revision: customer.revision,
  })
  if (error?.code === '40001') throw new Error('Fișa s-a schimbat. Redeschide-o și verifică soldul de puncte.')
  if (error?.code === '22023') throw new Error('Verifică numărul de puncte și datele clientului.')
  if (error) throw new Error('Salvarea nu a fost confirmată. Verifică fișa înainte de a încerca din nou.')
}

export async function venueReport(slug: string, days: number, signal: AbortSignal) {
  const { data, error } = await db.rpc('venue_insights', {
    venue_slug: slug, span_days: days,
  }).abortSignal(signal)
  if (error || !isReport(data)) throw new Error('Raportul nu a putut fi actualizat.')
  return data
}
