import { db } from '../../../shared/api/supabase'
import { readInvoice } from '../invoices/parser'
import type { IngredientIndex } from '../model'
import type { Connection, Message, SpvSource } from './types'

export class SessionChanged extends Error {}

async function request(action: string, slug: string, args: object, signal: AbortSignal) {
  const { data: { session } } = await db.auth.getSession()
  if (!session) throw new SessionChanged('Autentifică-te din nou pentru acces la facturi.')
  const response = await fetch('/api/spv/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
    body: JSON.stringify({ slug, ...args }), signal, cache: 'no-store', redirect: 'error',
  }).catch(() => { throw new Error('Nu am putut contacta serviciul SPV local.') })
  if (!response.ok) {
    const details = await response.json().catch(() => null)
    const message = details?.error ?? 'Serviciul SPV nu este disponibil.'
    if ([401, 409].includes(response.status)) throw new SessionChanged(message)
    throw new Error(message)
  }
  return response
}

export async function status(slug: string, signal: AbortSignal, disconnect = false): Promise<Connection | undefined> {
  // The LAN preview build can set NODE_ENV=production in the shared launcher process.
  if (import.meta.env.MODE !== 'development' || import.meta.env.VITE_SUPABASE_URL !== 'http://127.0.0.1:45321') return
  const response = await request(disconnect ? 'disconnect' : 'status', slug, {}, signal)
  const connection: Connection = await response.json()
  if (!connection.assignedCif || connection.assignedCif !== connection.cif) {
    return { ...connection, cif: undefined }
  }
  return connection
}

export async function connect(slug: string, input: string, signal: AbortSignal) {
  const cif = input.trim().replace(/^RO\s*/i, '')
  if (!/^[1-9][0-9]{1,9}$/.test(cif)) throw new Error('CIF-ul trebuie să aibă între 2 și 10 cifre.')
  const response = await request('connect', slug, { cif }, signal)
  const { url } = await response.json()
  if (new URL(url).origin !== 'https://logincert.anaf.ro') throw new Error('Adresa de autorizare ANAF este incorectă.')
  if (!signal.aborted) location.assign(url)
}

export async function received(slug: string, connection: Connection, messages: Message[], signal: AbortSignal) {
  if (!connection.cif || !messages.length) return messages
  const { data, error } = await db.rpc('spv_receipt_status', {
    venue_slug: slug, buyer_cif: connection.cif, environment: connection.environment,
    message_ids: messages.map(item => item.id),
  }).abortSignal(signal)
  if (error) throw new Error('Nu am putut verifica facturile repartizate. Actualizează lista.')
  const receipts = new Map(data.map(row => [row.message_id, row]))
  return messages.map(item => ({ ...item, receipt: receipts.get(item.id) }))
}

export async function inbox(slug: string, connection: Connection, days: number, signal: AbortSignal) {
  const { cif, environment } = connection
  const response = await request('inbox', slug, { cif, environment, days }, signal)
  const messages: Message[] = await response.json()
  messages.sort((a, b) => b.created.localeCompare(a.created))
  return received(slug, connection, messages, signal)
}

export async function review(slug: string, connection: Connection, message: Message, ingredients: IngredientIndex,
  signal: AbortSignal) {
  const { cif, environment } = connection
  if (!cif || message.receipt) throw new Error('Actualizează lista înainte de a verifica factura.')
  const response = await request('download', slug, { cif, environment, messageId: message.id }, signal)
  const proof = response.headers.get('X-SPV-Proof') ?? ''
  if (environment === 'prod' && !proof.trim()) {
    throw new Error('Proveniența facturii nu a fost confirmată. Descarcă din nou factura din SPV.')
  }
  const file = new File([await response.blob()], message.id + '.zip')
  const draft = await readInvoice(file, ingredients, cif)
  if (draft.supplierCif && message.supplierCif && message.supplierCif !== draft.supplierCif) {
    throw new Error('CIF-ul furnizorului din XML diferă de cel indicat în mesajul SPV.')
  }
  const source: SpvSource = { environment, messageId: message.id, buyerCif: cif, proof }
  return { draft, source }
}
