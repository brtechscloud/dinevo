import type { CartSnapshot } from './api'

export type Visit = { key: string, submission?: { cart: string, id: string } }

export function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // HTTP over LAN can lack randomUUID even when secure random bytes are available.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function readVisit(storageKey: string): Visit | null {
  try {
    const visit: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (!visit || typeof visit !== 'object' || !('key' in visit) || typeof visit.key !== 'string') return null
    const { key } = visit
    const submission = 'submission' in visit ? visit.submission : null
    if (!submission || typeof submission !== 'object'
      || !('cart' in submission) || typeof submission.cart !== 'string'
      || !('id' in submission) || typeof submission.id !== 'string') return { key }
    return { key, submission: { cart: submission.cart, id: submission.id } }
  } catch { return null }
}

export function remember(storageKey: string, visit: Visit | null) {
  try {
    if (visit) sessionStorage.setItem(storageKey, JSON.stringify(visit))
    else sessionStorage.removeItem(storageKey)
  } catch {
    // The active tab keeps the visit in memory when storage is disabled.
  }
}

export function submissionFor(visit: Visit, expected: CartSnapshot, shared: boolean) {
  const cart = JSON.stringify([shared, expected])
  return visit.submission?.cart === cart ? visit.submission : { cart, id: newId() }
}
