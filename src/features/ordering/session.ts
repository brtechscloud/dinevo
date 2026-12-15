import { newId } from '../../shared/id'
export { newId }
import type { CartSnapshot } from './api'

export type Visit = { key: string, submission?: { cart: string, id: string } }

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
