import { db } from '../../../shared/api/supabase'
import type { Json } from '../../../shared/api/database.types'
import { reviewHeader, type Draft } from '../invoices/parser'
import { decimal } from '../model'
import type { SpvSource } from '../spv/types'
import type { Arrival, BillPart, Buyer, Delivery, Permissions, ReceiptDocument, Resolution, SplitLine } from './types'

export type Intake = { company?: Buyer, deliveries: Delivery[], permissions: Permissions }

function isIntake(value: Json): value is Intake {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.deliveries)) return false
  const company = value.company
  const permissions = value.permissions
  return !!permissions && typeof permissions === 'object' && !Array.isArray(permissions)
    && ['receive', 'transfer', 'supply', 'costs', 'finance'].every(key => typeof permissions[key] === 'boolean')
    && (company === undefined || (!!company && typeof company === 'object' && !Array.isArray(company)
      && typeof company.cif === 'string' && typeof company.name === 'string' && Array.isArray(company.locations)))
}

export async function intake(slug: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('company_intake', { venue_slug: slug }).abortSignal(signal)
  if (error || !isIntake(data)) throw new Error('Nu am putut verifica firma și livrările acestei locații.')
  return { ...data, deliveries: data.deliveries.map(delivery => ({ ...delivery,
    bill_lines: delivery.bill_lines?.map((line, index) => ({ ...line, line: index }))
  })) }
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

export async function receiveDelivery(slug: string, id: string, lines: Arrival[], receivedOn: string, requestId: string) {
  const { data, error } = await db.rpc('confirm_bill_receipt', {
    venue_slug: slug, delivery_id: id, lines, received_on: receivedOn, request_id: requestId,
  })
  if (error || !data) throw new Error(failure(error?.code))
  return data
}

export async function resolveDelivery(slug: string, id: string, lines: Resolution[], requestId: string) {
  const { data, error } = await db.rpc('resolve_bill_delivery', {
    venue_slug: slug, delivery_id: id, lines, request_id: requestId,
  })
  if (error || !data) throw new Error(failure(error?.code))
}

export async function closeDelivery(slug: string, id: string, reason: string, requestId: string) {
  const { data, error } = await db.rpc('close_bill_delivery', {
    venue_slug: slug, delivery_id: id, reason, request_id: requestId,
  })
  if (error || !data) throw new Error(failure(error?.code))
}

export async function moveDelivery(slug: string, id: string, destination: string, lines: BillPart[], reason: string, requestId: string) {
  const { data, error } = await db.rpc('move_bill_delivery', {
    venue_slug: slug, delivery_id: id, destination_slug: destination, lines, reason, request_id: requestId,
  })
  if (error || !data) throw new Error(failure(error?.code))
}

export async function returnReceipt(slug: string, id: string, lines: BillPart[], reason: string, requestId: string) {
  const { data, error } = await db.rpc('return_bill_receipt', {
    venue_slug: slug, receipt_id: id, lines, reason, request_id: requestId,
  })
  if (error?.code === 'PT409') {
    if (error.message === 'Lotul recepției nu este identificat.') {
      throw new Error('Soldul acestei recepții vechi nu poate fi atribuit unui lot. Verifică inventarul înainte de retur.')
    }
    const balance = error.details && /^\d+(\.\d+)?$/.test(error.details)
      ? ' Sold local pe lot · ' + Number(error.details).toLocaleString('ro-RO') + '.' : ''
    throw new Error('Cantitatea depășește stocul lotului recepționat.' + balance)
  }
  if (error || !data) throw new Error(failure(error?.code))
}

export async function recordStorno(slug: string, id: string, reference: string, amount: number, lines: BillPart[], requestId: string) {
  const { data, error } = await db.rpc('record_bill_storno', {
    venue_slug: slug, bill_id: id, reference, amount_bani: amount, lines, request_id: requestId,
  })
  if (error || !data) throw new Error(failure(error?.code))
}

export async function receiptDocument(slug: string, id: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('bill_receipt_document', { venue_slug: slug, receipt_id: id }).abortSignal(signal)
  if (error || !data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.lines)) {
    throw new Error('Nu am putut încărca nota de recepție.')
  }
  return data as unknown as ReceiptDocument
}

export async function receivingStores(slug: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('receiving_stores', { venue_slug: slug }).abortSignal(signal)
  if (error || !Array.isArray(data) || !data.every(store => store && typeof store === 'object'
    && !Array.isArray(store) && typeof store.id === 'string' && typeof store.name === 'string'
    && ['kitchen', 'bar', 'central'].includes(String(store.kind)))) {
    throw new Error('Nu am putut încărca depozitele locației.')
  }
  return data as unknown as import('./types').ReceivingStore[]
}
