import { db } from '../../shared/api/supabase'

export type CountLine = {
  ingredient_id: string
  lot_id: string | null
  expected_qty: number
  revision: number
  counted_qty: number
  lot_code?: string
  expires_on?: string
}

export type LossLine = {
  ingredient_id: string
  lot_id: string
  expected_qty: number
  revision: number
  quantity: number
}

export type Posting =
  | { kind: 'count', store: string, lines: CountLine[], reason: string, id: string }
  | { kind: 'loss', store: string, lines: LossLine[], reason: string, id: string }

export class PostingError extends Error {
  constructor(public kind: 'conflict' | 'denied' | 'invalid' | 'unknown', message: string) {
    super(message)
  }
}

export async function submitPosting(slug: string, entry: Posting) {
  const args = { venue_slug: slug, store_id: entry.store, lines: entry.lines, reason: entry.reason, request_id: entry.id }
  const { error } = entry.kind === 'count'
    ? await db.rpc('post_lot_count', args)
    : await db.rpc('post_lot_loss', args)
  if (!error) return
  if (error.code === 'PT409' || error.code === '40001') {
    throw new PostingError('conflict', 'Stocul s-a schimbat. Recitește mișcările și verifică diferențele.')
  }
  if (error.code === '42501') throw new PostingError('denied', 'Nu ai permisiunea de a modifica stocul acestei locații.')
  if (error.code === '22023' || error.code === 'P0002' || error.code === '23514') {
    throw new PostingError('invalid', 'Datele nu mai sunt valide. Verifică loturile și cantitățile.')
  }
  throw new PostingError('unknown', 'Confirmarea lipsește. Poți reîncerca aceeași cerere fără a dubla înregistrarea.')
}
