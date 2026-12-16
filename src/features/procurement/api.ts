import { db } from '../../shared/api/supabase'
import type { Data, Supplier } from './model'

function check(error: { code: string } | null) {
  if (!error) return
  throw new Error(
    error.code === '42501'
      ? 'Nu ai acces la această operațiune.'
      : error.code === '40001' || error.code === 'PT409'
        ? 'Datele s-au schimbat. Verifică lista înainte de a continua.'
        : error.code === '23505'
          ? 'Furnizorul sau asocierea există deja.'
          : 'Operațiunea nu a fost confirmată. Verifică lista înainte de a încerca din nou.',
  )
}

export async function overview(slug: string): Promise<Data> {
  const { data, error } = await db.rpc('procurement_overview', { venue_slug: slug })
  check(error)
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    typeof data.location !== 'string' ||
    !['suppliers', 'ingredients', 'usage', 'prices', 'orders', 'deliveries'].every((k) =>
      Array.isArray(data[k]),
    )
  )
    throw new Error('Nu am putut citi aprovizionarea.')
  return data as unknown as Data
}

export async function saveSupplier(slug: string, profile: Supplier) {
  const { error } = await db.rpc('supplier_save', {
    venue_slug: slug,
    // PostgreSQL accepts NULL for a new supplier; generated UUID arguments are non-nullable.
    supplier_id: (profile.id || null) as unknown as string,
    supplier_name: profile.name,
    contact_name: profile.contact,
    contact_email: profile.email,
    payment_terms: profile.terms,
    ingredient_ids: profile.ingredients,
    enabled: profile.active,
  })
  check(error)
}

export type OrderEntry = { ingredient_id: string; quantity: number; unit_bani: number | null }
export async function placeOrder(
  slug: string,
  supplier: string,
  day: string,
  lines: OrderEntry[],
  request: string,
) {
  const { data, error } = await db.rpc('supply_order', {
    venue_slug: slug,
    supplier_id: supplier,
    delivery_date: day,
    lines,
    request_id: request,
  })
  check(error)
  if (!data) throw new Error('Comanda nu a fost confirmată. Verifică lista.')
  return data
}

export async function linkDelivery(slug: string, purchase: string, delivery: string) {
  const { error } = await db.rpc('supply_link', {
    venue_slug: slug,
    purchase_id: purchase,
    delivery_id: delivery,
  })
  check(error)
}

export async function cancelOrder(slug: string, purchase: string) {
  const { error } = await db.rpc('resolve_purchase', {
    venue_slug: slug,
    purchase_id: purchase,
    receive: false,
  })
  check(error)
}
