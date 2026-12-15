import { db } from '../../shared/api/supabase'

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

export async function listVenues(signal: AbortSignal): Promise<Venue[]> {
  const { data, error } = await db.rpc('service_venues').abortSignal(signal)
  if (error) throw new Error('Nu am putut încărca localurile.')
  return data
}

export async function loadBoard(slug: string, signal: AbortSignal): Promise<Board> {
  const { data, error } = await db.rpc('service_board', { venue_slug: slug }).abortSignal(signal)
  if (error?.code === '42501') throw new AccessRevoked()
  if (error) throw new Error('Conexiune întreruptă. Reîncercăm automat.')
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
