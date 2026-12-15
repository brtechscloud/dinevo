import { db } from '../../shared/api/supabase'
import type { Json } from '../../shared/api/database.types'

export type Venue = { slug: string, name: string, role: 'admin' | 'waiter' }
export type ServiceRequest = {
  id: string
  label: string
  status: 'pending' | 'accepted'
  created_at: string
  mine: boolean
}
export type Board = {
  role: Venue['role']
  points: { id: string, label: string }[]
  staff: { id: string, name: string }[]
  requests: ServiceRequest[]
}

function isRecord(value: Json): value is { [key: string]: Json | undefined } {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isVenue(value: Json): value is Venue {
  return isRecord(value) && typeof value.name === 'string' && typeof value.slug === 'string'
    && (value.role === 'admin' || value.role === 'waiter')
}

function isBoard(value: Json): value is Board {
  return isRecord(value) && (value.role === 'admin' || value.role === 'waiter')
    && Array.isArray(value.points) && value.points.every(p =>
      isRecord(p) && typeof p.id === 'string' && typeof p.label === 'string')
    && Array.isArray(value.staff) && value.staff.every(s =>
      isRecord(s) && typeof s.id === 'string' && typeof s.name === 'string')
    && Array.isArray(value.requests) && value.requests.every(r =>
      isRecord(r) && typeof r.id === 'string' && typeof r.label === 'string' && typeof r.mine === 'boolean'
      && typeof r.created_at === 'string' && Number.isFinite(Date.parse(r.created_at))
      && (r.status === 'pending' || r.status === 'accepted'))
}

export async function listVenues(signal: AbortSignal): Promise<Venue[]> {
  const { data, error } = await db.rpc('service_venues').abortSignal(signal)
  if (error || !Array.isArray(data) || !data.every(isVenue)) throw new Error('Nu am putut încărca localurile.')
  return data
}

export async function loadBoard(slug: string, signal: AbortSignal): Promise<Board> {
  const { data, error } = await db.rpc('service_board', { venue_slug: slug }).abortSignal(signal)
  if (error?.code === '42501') throw new AccessRevoked()
  if (error || !isBoard(data)) throw new Error('Nu am putut încărca cererile de servire.')
  return data
}

export class AccessRevoked extends Error {}

export async function advance(request: ServiceRequest) {
  const { error } = await db.rpc('advance_service', {
    request_id: request.id, next_status: request.status === 'pending' ? 'accepted' : 'done',
  })
  if (error?.code === '40001') throw new Error('Cererea a fost deja actualizată.')
  if (error) throw new Error('Modificarea nu a fost confirmată. Verifică starea cererii.')
}
