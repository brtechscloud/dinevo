import { db } from '../../shared/api/supabase'
import type { Point } from '../../shared/workspace'

const closeErrors: Record<string, string> = {
  cart_not_empty: 'Au rămas produse netrimise. Oaspeții pot comanda sau poți goli coșul din Note de plată.',
  orders_unfinished: 'Marchează toate produsele ca servite înainte de a încheia vizita.',
  bill_unpaid: 'Înregistrează plata integrală a notei înainte de a încheia vizita.',
}

function failure(error: { code: string, message: string }) {
  switch (error.code) {
    case '23503': return new Error(closeErrors[error.message] ?? 'Încheie mai întâi cererea de servire și vizita activă.')
    case '23505': return new Error('Există deja un punct de servire cu acest nume.')
    case '22023': return new Error('Verifică datele și numărul de locuri disponibile.')
    case '42501': return new Error('Verifică rolul și tura activă în Echipă.')
    case 'P0002':
    case 'PT409': return new Error('Datele s-au schimbat. Verifică din nou punctul și echipa în tură.')
    default: return new Error('Nu am putut confirma modificarea. Verifică situația din sală înainte să reîncerci.')
  }
}

export async function savePoint(slug: string, point: Omit<Point, 'visit' | 'id'>, id?: string) {
  const { error } = await db.rpc('configure_point', {
    venue_slug: slug,
    point_id: id,
    point_label: point.label,
    zone_name: point.zone,
    point_kind: point.kind,
    seat_count: point.seats,
    sort_index: point.position,
  })
  if (error) throw failure(error)
}

export async function removePoint(id: string) {
  const { error } = await db.rpc('remove_service_point', { point_id: id })
  if (error) throw failure(error)
}

export async function openVisit(id: string, guests: number) {
  const { data, error } = await db.rpc('open_visit', { point_id: id, guests_count: guests })
  if (error?.code === '23505') throw new Error('Un coleg a deschis deja vizita.')
  if (error) throw failure(error)
  return data
}

export async function assignVisit(id: string, member: string) {
  const { error } = await db.rpc('assign_visit', { visit_id: id, member_id: member || undefined })
  if (error) throw failure(error)
}

export async function closeVisit(id: string) {
  const { error } = await db.rpc('close_visit', { visit_id: id })
  if (error) throw failure(error)
}
