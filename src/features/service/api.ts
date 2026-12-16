import { db } from '../../shared/api/supabase'
import type { Json } from '../../shared/api/database.types'
import type { Board, ServiceRequest, Venue } from '../../shared/workspace'
import { isPermission, isStaffRole } from '../../shared/permissions'
export type { Board, ServiceRequest, Venue }

function isRecord(value: Json): value is { [key: string]: Json | undefined } {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isVenue(value: Json): value is Venue {
  return isRecord(value) && typeof value.name === 'string' && typeof value.slug === 'string'
    && typeof value.home === 'string' && typeof value.address === 'string'
    && typeof value.organization === 'string' && typeof value.revision === 'string'
    && (value.role === 'admin' ? typeof value.organization_revision === 'string' : value.organization_revision === null)
    && (value.role === 'admin' || value.role === 'waiter')
    && isStaffRole(value.staff_role) && Array.isArray(value.permissions) && value.permissions.every(isPermission)
}

function isBoard(value: Json): value is Board {
  return isRecord(value) && typeof value.menu_id === 'string' && (value.role === 'admin' || value.role === 'waiter')
    && isStaffRole(value.staff_role) && Array.isArray(value.permissions) && value.permissions.every(isPermission)
    && Array.isArray(value.points) && value.points.every(p =>
      isRecord(p) && typeof p.id === 'string' && typeof p.label === 'string'
      && typeof p.zone === 'string' && typeof p.seats === 'number' && typeof p.position === 'number'
      && (p.kind === 'table' || p.kind === 'room' || p.kind === 'bar')
      && (p.visit === null || (p.visit && isRecord(p.visit) && typeof p.visit.id === 'string'
        && (p.visit.pin === null || typeof p.visit.pin === 'string') && typeof p.visit.opened_at === 'string'
        && (p.visit.assignee === null || typeof p.visit.assignee === 'string') && typeof p.visit.party_size === 'number')))
    && Array.isArray(value.staff) && value.staff.every(s =>
      isRecord(s) && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.mine === 'boolean'
      && isStaffRole(s.role) && (s.shift_since === null || typeof s.shift_since === 'string'))
    && Array.isArray(value.tickets) && value.tickets.every(t => isRecord(t) && typeof t.id === 'string'
      && typeof t.label === 'string' && (t.status === 'ready' || t.status === 'queued'))
    && typeof value.layout_revision === 'number' && typeof value.pending_reservations === 'number'
    && typeof value.pending_orders === 'number'
    && Array.isArray(value.bookings)
    && value.bookings.every(r => isRecord(r) && typeof r.id === 'string' && typeof r.point_id === 'string'
      && typeof r.starts_at === 'string' && typeof r.ends_at === 'string')
    && Array.isArray(value.requests) && value.requests.every(r =>
      isRecord(r) && typeof r.id === 'string' && typeof r.label === 'string' && typeof r.mine === 'boolean'
      && typeof r.point_id === 'string' && typeof r.created_at === 'string' && Number.isFinite(Date.parse(r.created_at))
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
  if (error || !isBoard(data)) throw new Error('Nu am putut încărca datele localului.')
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
