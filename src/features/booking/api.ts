import { db } from '../../shared/api/supabase'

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
export type Booking = {
  status: keyof typeof statusLabel
  starts_at: string
  ends_at: string
  guests_count: number
  space_name: string | null
  kind: Kind
}
export type Request = Pick<Booking, 'starts_at' | 'ends_at' | 'guests_count'> & {
  option: Option, customer_name: string, contact: string, notes: string
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isOption(value: unknown): value is Option {
  return record(value) && (value.space_id === null || typeof value.space_id === 'string')
    && typeof value.name === 'string' && typeof value.kind === 'string' && Object.hasOwn(kindName, value.kind)
    && typeof value.capacity === 'number' && Number.isInteger(value.capacity) && value.capacity > 0
}

function isBooking(value: unknown): value is Booking {
  return record(value) && typeof value.status === 'string' && Object.hasOwn(statusLabel, value.status)
    && typeof value.kind === 'string' && Object.hasOwn(kindName, value.kind)
    && typeof value.starts_at === 'string' && Number.isFinite(Date.parse(value.starts_at))
    && typeof value.ends_at === 'string' && Number.isFinite(Date.parse(value.ends_at))
    && (value.space_name === null || typeof value.space_name === 'string')
    && Number.isInteger(value.guests_count)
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

export async function sendRequest(slug: string, key: string, { option, ...fields }: Request) {
  const { data, error } = await db.rpc('request_reservation', {
    venue_slug: slug, guest_key: key, point_kind: option.kind, ...fields,
    ...(option.space_id ? { space_id: option.space_id } : {}),
  })
  if (!error && data) return 'sent'
  if (error?.code === '40001') return 'stale'
  if (error?.code === '22023') return 'invalid'
  return 'unknown'
}
