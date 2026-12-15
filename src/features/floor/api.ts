import { db } from '../../shared/api/supabase'
import type { Json } from '../../shared/api/database.types'
import type { Point } from '../../shared/workspace'

const closeErrors: Record<string, string> = {
  orders_pending: 'Confirmă sau refuză comenzile în așteptare înainte de a închide vizita.',
  cart_not_empty: 'Au rămas produse netrimise. Oaspeții pot comanda sau poți goli coșul din Note de plată.',
  orders_unfinished: 'Marchează toate produsele ca servite înainte de a încheia vizita.',
  bill_unpaid: 'Înregistrează plata integrală a notei înainte de a încheia vizita.',
}

function failure(error: { code: string, message: string }) {
  switch (error.code) {
    case '23503': return new Error(closeErrors[error.message] ?? 'Verifică vizitele, cererile active și rezervările confirmate pentru acest punct.')
    case '23505': return new Error('Există deja un punct de servire cu acest nume.')
    case '22023': return new Error('Verifică datele și numărul de locuri disponibile.')
    case '42501': return new Error('Verifică rolul și tura activă în Echipă.')
    case 'P0002':
    case 'PT409': return new Error('Verifică vizita, capacitatea rezervată și echipa în tură înainte de a salva.')
    default: return new Error('Nu am putut confirma modificarea. Verifică starea punctului înainte să reîncerci.')
  }
}

export async function savePoint(slug: string, point: Omit<Point, 'visit' | 'id'>, id?: string, gallery?: Json) {
  const { error } = await db.rpc('configure_point_with_gallery', {
    venue_slug: slug,
    point_id: id,
    point_label: point.label,
    zone_name: point.zone,
    point_kind: point.kind,
    seat_count: point.seats,
    sort_index: point.position,
    gallery_change: gallery,
  })
  if (error?.message === 'gallery_changed') throw new Error('Galeria s-a schimbat între timp. Redeschide punctul pentru a vedea fotografiile actuale.')
  if (error) throw failure(error)
}

export async function removePoint(id: string) {
  const { error } = await db.rpc('remove_service_point', { point_id: id })
  if (error) throw failure(error)
}

export async function openVisit(id: string, guests: number) {
  const { data, error } = await db.rpc('open_visit', { point_id: id, guests_count: guests })
  if (error?.code === '23505') throw new Error('Un coleg a deschis deja vizita.')
  if (error?.code === 'PT409') throw new Error('Există o rezervare activă. Înregistrează sosirea din Rezervări.')
  if (error) throw failure(error)
  return data
}

export async function setVisitSize(id: string, guests: number, expected: number) {
  const { error } = await db.rpc('set_visit_size', {
    visit_id: id, guests_count: guests, expected_count: expected,
  })
  if (error?.code === '40001') throw new Error('Vizita s-a schimbat. Verifică numărul actual de oaspeți.')
  if (error) throw failure(error)
}

export async function assignVisit(id: string, member: string) {
  const { error } = await db.rpc('assign_visit', { visit_id: id, member_id: member || undefined })
  if (error) throw failure(error)
}

export async function closeVisit(id: string) {
  const { error } = await db.rpc('close_visit', { visit_id: id })
  if (error) throw failure(error)
}
