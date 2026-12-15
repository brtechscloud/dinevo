import { db } from '../../../shared/api/supabase'
import type { Json } from '../../../shared/api/database.types'
import { reviewHeader, type Draft } from '../invoices/parser'
import { decimal } from '../model'
import type { SpvSource } from '../spv/types'
import type { Arrival, Buyer, Delivery, SplitLine } from './types'

export type Intake = { company?: Buyer, deliveries: Delivery[] }

function isIntake(value: Json): value is Intake {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.deliveries)) return false
  const company = value.company
  return company === undefined || (!!company && typeof company === 'object' && !Array.isArray(company)
    && typeof company.cif === 'string' && typeof company.name === 'string' && Array.isArray(company.locations))
}

export async function intake(slug: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('company_intake', { venue_slug: slug }).abortSignal(signal)
  if (error || !isIntake(data)) throw new Error('Nu am putut verifica firma și livrările acestei locații.')
  return data
}

export function prepareBill(slug: string, company: Buyer, draft: Draft, rows: SplitLine[], source?: SpvSource) {
  const { supplier, number, issued_on } = reviewHeader(draft)
  if ((draft.buyerCif && draft.buyerCif !== company.cif) || (source && source.buyerCif !== company.cif)) {
    throw new Error('Firma s-a schimbat. Verifică din nou factura.')
  }
  if (source && (source.environment !== 'prod' || !source.proof)) {
    throw new Error('Această factură poate fi doar previzualizată.')
  }
  if (!rows.length) throw new Error('Păstrează cel puțin un articol pentru stoc.')
  const destinations = new Map<string, { line: number, quantity: number }[]>()
  const lines = rows.map((row, line) => {
    const name = row.name.trim()
    const unit = row.unit
    const hint = 'Linia ' + (row.index + 1) + ' · '
    if (!name || name.length > 100 || !unit) throw new Error(hint + 'Verifică denumirea și unitatea.')
    const quantity = decimal(row.quantity)
    let rest = Math.round(quantity * 1000)
    for (const location of company.locations) {
      const input = row.shares[location.slug]
      const part = input?.trim() ? decimal(input) : 0
      if (!part) continue
      rest -= Math.round(part * 1000)
      const parts = destinations.get(location.slug) ?? []
      parts.push({ line, quantity: part })
      destinations.set(location.slug, parts)
    }
    if (!quantity || rest !== 0) throw new Error(hint + 'Repartizează exact cantitatea de pe factură.')
    return { name, unit, quantity, unit_bani: decimal(row.price, true) }
  })
  return {
    venue_slug: slug, buyer_cif: company.cif, supplier_name: supplier, supplier_cif: draft.supplierCif ?? '',
    invoice_number: number, issued_on, lines, message_id: source?.messageId ?? '', proof: source?.proof ?? '',
    allocations: Array.from(destinations, ([slug, lines]) => ({ slug, lines })),
  }
}

function failure(code?: string) {
  if (code === '23505') return 'Factura sau mesajul SPV există deja. Verifică livrările și istoricul firmei.'
  if (code === '40001') return 'Datele s-au schimbat. Închide formularul și verifică livrările înainte de a continua.'
  if (code === '42501' || code === 'PT409') return 'Verifică firma, locația și dreptul de acces. Redeschide factura.'
  if (code?.startsWith('22')) return 'Verifică data facturii, cantitățile, costurile și unitățile.'
  return 'Salvarea nu a fost confirmată. Verifică livrările înainte de a reîncerca.'
}

export async function allocate(bill: ReturnType<typeof prepareBill>, requestId: string) {
  const { data, error } = await db.rpc('allocate_company_bill', { ...bill, request_id: requestId })
  if (error || !data) throw new Error(failure(error?.code))
  return data
}

export async function confirmDelivery(slug: string, id: string, lines: Arrival[], requestId: string) {
  const { data, error } = await db.rpc('confirm_bill_delivery', {
    venue_slug: slug, delivery_id: id, lines, request_id: requestId,
  })
  if (error || !data) throw new Error(failure(error?.code))
}
