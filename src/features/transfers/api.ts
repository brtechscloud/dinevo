import { db } from '../../shared/api/supabase'
import { parseLines, type Decision, type DraftLine, type Workspace } from './model'

export async function readTransfers(slug: string, signal: AbortSignal) {
  const { data, error } = await db
    .rpc('transfer_workspace', { venue_slug: slug })
    .abortSignal(signal)
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Nu am putut încărca transferurile. Verifică accesul și conexiunea.')
  }
  return data as unknown as Workspace
}
export async function dispatchTransfer(
  slug: string,
  source: string,
  destination: string,
  lines: DraftLine[],
  requestId: string,
) {
  const parsed = parseLines(lines)
  let result
  try {
    result = await db.rpc('dispatch_stock_transfer', {
      venue_slug: slug,
      source_store: source,
      destination_store: destination,
      lines: parsed,
      request_id: requestId,
    })
  } catch {
    throw new UncertainDispatch()
  }
  const { error } = result
  if (!error) return
  if (['PT409', '42501', '22023'].includes(error.code)) {
    throw new Error(
      error.code === 'PT409'
        ? error.message
        : 'Transferul nu este permis. Verifică datele și accesul.',
    )
  }
  throw new UncertainDispatch()
}
export class UncertainDispatch extends Error {
  constructor() {
    super('Expedierea nu a fost confirmată. Reîncearcă aceeași cerere pentru a evita dublarea.')
  }
}
export async function resolveTransfer(slug: string, decision: Decision, reason: string) {
  const { error } = await db.rpc('resolve_stock_transfer', {
    venue_slug: slug,
    transfer_id: decision.id,
    action: decision.action,
    reason: reason.trim() || undefined,
  })
  if (error)
    throw new Error(
      error.code === 'PT409'
        ? error.message
        : 'Operațiunea nu a fost confirmată. Actualizează lista.',
    )
}
export async function createCentralStore(slug: string, name: string) {
  const { error } = await db.rpc('create_stock_store', {
    venue_slug: slug,
    store_name: name.trim(),
  })
  if (error)
    throw new Error(
      error.code === 'PT409' ? error.message : 'Depozitul nu a putut fi creat. Poate exista deja.',
    )
}
