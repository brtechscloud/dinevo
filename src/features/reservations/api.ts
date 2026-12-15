import { db } from '../../shared/api/supabase'
import { readLayout } from '../floor/layout/api'
import type { Snapshot } from '../floor/layout/types'
import { labels, type Action, type Reservation } from './model'

function isReservation(data: unknown): data is Reservation {
  const row = data as Partial<Reservation> | null
  return !!row && typeof row.id === 'string' && Number.isSafeInteger(row.revision)
    && typeof row.status === 'string' && Object.hasOwn(labels, row.status)
    && (row.kind === 'table' || row.kind === 'room' || row.kind === 'bar')
    && [row.point_id, row.point_label, row.space_id, row.space_name, row.preferred_id, row.preferred_label,
      row.proposed_id, row.proposed_label, row.declined_label].every(s => s === null || typeof s === 'string')
    && [row.customer_name, row.contact, row.notes].every(s => typeof s === 'string')
    && Number.isInteger(row.guests_count)
    && [row.starts_at, row.ends_at].every(s => typeof s === 'string' && Number.isFinite(Date.parse(s)))
}

export async function schedule(slug: string, day: string, signal: AbortSignal, knownLayout?: Snapshot) {
  const [layout, { data, error }] = await Promise.all([
    knownLayout ?? readLayout(slug, signal),
    db.rpc('reservations', { venue_slug: slug, business_day: day }).abortSignal(signal),
  ])
  if (error || !Array.isArray(data) || !data.every(isReservation)) {
    throw new Error('Nu am putut citi rezervările localului.')
  }
  const rows = data.sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  return { day, layout, rows }
}

const errors: Record<string, string> = {
  '40001': 'Rezervarea sau spațiul s-a schimbat. Închide formularul și verifică lista actualizată.',
  '42501': 'Verifică accesul la local și dacă ai început tura.',
  '22023': 'Verifică intervalul, datele clientului și capacitatea locului ales.',
  '23P01': 'Există o altă rezervare în acest interval. Alege alt loc sau schimbă ora.',
  '23505': 'Locul este ocupat. Încheie mai întâi vizita anterioară din planul locației.',
  PT409: 'Locul confirmat cu oaspetele nu poate fi schimbat.',
  P0002: 'Rezervarea sau locul nu mai există. Verifică lista actualizată.',
}

function problem(code?: string) {
  return new Error(errors[code ?? ''] ?? 'Modificarea nu a fost confirmată. Verifică agenda înainte de a încerca din nou.')
}

type Conflict = { point_id: string, reservation_id: string }
function isConflict(value: unknown): value is Conflict {
  const item = value as Partial<Conflict> | null
  return typeof item?.point_id === 'string' && typeof item.reservation_id === 'string'
}

export async function taken(slug: string, start: string, end: string, exclude: string | undefined, signal: AbortSignal) {
  const { data, error } = await db.rpc('reservation_conflicts', {
    venue_slug: slug, starts_at: start, ends_at: end,
  }).abortSignal(signal)
  if (error?.code === '22023') throw new Error('Verifică orele de început și de sfârșit.')
  if (error || !Array.isArray(data) || !data.every(isConflict)) {
    throw new Error('Nu am putut verifica disponibilitatea.')
  }
  return new Set(data.filter(item => item.reservation_id !== exclude).map(item => item.point_id))
}

type Details = Pick<Reservation, 'customer_name' | 'contact' | 'guests_count' | 'starts_at' | 'ends_at' | 'notes'>

export async function save(slug: string, pointId: string, details: Details, row?: Reservation) {
  const { data, error } = await db.rpc('save_reservation', {
    venue_slug: slug, point_id: pointId, ...details,
    reservation_id: row?.id, expected_revision: row?.revision,
  })
  if (error || !data) throw problem(error?.code)
}

export async function act(row: Reservation, action: Action) {
  const { error } = await db.rpc('reservation_action', {
    reservation_id: row.id, expected_revision: row.revision, action_name: action,
  })
  if (error?.code === '22023') throw new Error('Verifică ora rezervării și starea vizitei.')
  if (error) throw problem(error.code)
}

export async function propose(row: Reservation, pointId: string) {
  const { error } = await db.rpc('propose_reservation', {
    reservation_id: row.id, point_id: pointId, expected_revision: row.revision,
  })
  if (error) throw problem(error.code)
}
