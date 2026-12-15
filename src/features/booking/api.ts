import { db } from '../../shared/api/supabase'
import { isLevel } from '../floor/layout/api'
import type { Level } from '../floor/layout/types'

export const kindName = { table: 'Masă', bar: 'Loc la bar', room: 'Cameră' }
export const statusLabel = {
  pending: 'În așteptarea confirmării',
  confirmed: 'Rezervare confirmată',
  arrived: 'Sosire înregistrată',
  completed: 'Rezervare încheiată',
  cancelled: 'Rezervare anulată',
  no_show: 'Neprezentare',
}
type Kind = keyof typeof kindName
export type Option = { space_id: string | null, kind: Kind, name: string, capacity: number }
type Place = { point_id: string, label: string, level_name: string | null, available: boolean }
export type Candidate = Place & { level_id: string | null, capacity: number }
export type Plan = { levels: Level[], points: Candidate[] }
export type Booking = {
  revision: number
  status: keyof typeof statusLabel
  starts_at: string
  ends_at: string
  guests_count: number
  space_name: string | null
  kind: Kind
  preferred_point_id: string | null
  preferred_label: string | null
  point_id: string | null
  point_label: string | null
  alternative: (Place & { space_name: string }) | null
}
export type Search = Pick<Booking, 'starts_at' | 'ends_at' | 'guests_count'> & { option: Option }
export type Request = Search & {
  preferred_point_id?: string, customer_name: string, contact: string, notes: string
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isOption(value: unknown): value is Option {
  return record(value) && (value.space_id === null || typeof value.space_id === 'string')
    && typeof value.name === 'string' && typeof value.kind === 'string' && Object.hasOwn(kindName, value.kind)
    && typeof value.capacity === 'number' && Number.isInteger(value.capacity) && value.capacity > 0
}

function nullableText(value: unknown) {
  return value === null || typeof value === 'string'
}

function isPlace(value: unknown): value is Place & Record<string, unknown> {
  return record(value) && typeof value.point_id === 'string' && typeof value.label === 'string'
    && nullableText(value.level_name) && typeof value.available === 'boolean'
}

function isCandidate(value: unknown): value is Candidate {
  return record(value) && isPlace(value) && nullableText(value.level_id)
    && typeof value.capacity === 'number' && Number.isInteger(value.capacity) && value.capacity > 0
}

function isPlan(value: unknown): value is Plan {
  return record(value) && Array.isArray(value.levels) && value.levels.every(isLevel)
    && Array.isArray(value.points) && value.points.every(isCandidate)
}

function isBooking(value: unknown): value is Booking {
  return record(value) && typeof value.status === 'string' && Object.hasOwn(statusLabel, value.status)
    && typeof value.kind === 'string' && Object.hasOwn(kindName, value.kind)
    && typeof value.starts_at === 'string' && Number.isFinite(Date.parse(value.starts_at))
    && typeof value.ends_at === 'string' && Number.isFinite(Date.parse(value.ends_at))
    && nullableText(value.space_name) && Number.isInteger(value.guests_count) && Number.isInteger(value.revision)
    && nullableText(value.preferred_point_id) && nullableText(value.preferred_label)
    && nullableText(value.point_id) && nullableText(value.point_label)
    && (value.alternative === null || (record(value.alternative) && isPlace(value.alternative)
      && typeof value.alternative.space_name === 'string'))
}

export async function getOptions(slug: string, signal: AbortSignal): Promise<Option[]> {
  const { data, error } = await db.rpc('reservation_options', { venue_slug: slug }).abortSignal(signal)
  const options: unknown = data
  if (error || !Array.isArray(options) || !options.every(isOption)) {
    throw new Error('Nu am putut încărca opțiunile de rezervare.')
  }
  return options
}

export async function getBooking(key: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('reservation_status', { guest_key: key }).abortSignal(signal)
  if (error?.code === '42501') return null
  if (error || !isBooking(data)) throw new Error('Nu am putut verifica starea rezervării.')
  return data
}

export async function getPlan(slug: string, { option, ...fields }: Search, signal: AbortSignal): Promise<Plan> {
  const { data, error } = await db.rpc('reservation_plan', {
    venue_slug: slug, point_kind: option.kind, ...fields,
    ...(option.space_id ? { space_id: option.space_id } : {}),
  }).abortSignal(signal)
  if (error?.code === '22023') throw new Error('Verifică intervalul și numărul de persoane.')
  if (error || !isPlan(data)) throw new Error('Nu am putut verifica locurile disponibile.')
  return data
}

export async function answerReservation(key: string, revision: number, accept: boolean) {
  const { error } = await db.rpc('answer_reservation', {
    guest_key: key, expected_revision: revision, accept,
  })
  if (error?.code === '23P01') throw new Error('Locul propus nu mai este disponibil.')
  if (error?.code === '40001') throw new Error('Propunerea s-a schimbat. Verifică rezervarea actualizată.')
  if (error) throw new Error('Nu am primit confirmarea. Verifică starea rezervării.')
}

export async function sendRequest(slug: string, key: string, { option, ...fields }: Request) {
  const { data, error } = await db.rpc('request_reservation', {
    venue_slug: slug, guest_key: key, point_kind: option.kind, ...fields,
    ...(option.space_id ? { space_id: option.space_id } : {}),
  })
  if (!error && data) return 'sent'
  if (error?.code === '40001' || error?.code === '23P01') return 'stale'
  if (error?.code === '22023') return 'invalid'
  return 'unknown'
}
