import { db } from '../../shared/api/supabase'

export type RequestStatus = 'pending' | 'accepted' | 'done'

// Missing or malformed QR/request identifiers are terminal. Transport failures are not.
function invalid(code: string) {
  return code === 'P0002' || code === '22P02'
}

export async function fetchPoint(slug: string, pointId: string, signal: AbortSignal): Promise<string | null> {
  const { data, error } = await db.rpc('service_point', {
    venue_slug: slug, point_id: pointId,
  }).abortSignal(signal)
  if (error && invalid(error.code)) return null
  if (error || !data || typeof data !== 'object' || Array.isArray(data) || typeof data.label !== 'string') {
    throw new Error('Locul nu a putut fi verificat.')
  }
  return data.label
}

export async function requestService(slug: string, pointId: string): Promise<string | null> {
  const { data, error } = await db.rpc('request_service', { venue_slug: slug, point_id: pointId })
  if (error && invalid(error.code)) return null
  if (error || !data) throw new Error('Nu am putut confirma trimiterea cererii.')
  return data
}

export async function fetchStatus(pointId: string, requestId: string, signal: AbortSignal): Promise<RequestStatus | null> {
  const { data, error } = await db.rpc('service_status', {
    point_id: pointId, request_id: requestId,
  }).abortSignal(signal)
  if (error && invalid(error.code)) return null
  if (error || (data !== 'pending' && data !== 'accepted' && data !== 'done')) {
    throw new Error('Starea cererii nu este disponibilă.')
  }
  return data
}
