import { Buffer } from 'node:buffer'

export type Config = {
  clientId: string
  clientSecret: string
  redirectUri: string
  environment: 'test' | 'prod'
}

export type Tokens = { access: string, refresh: string, expiresAt: number }
export type Message = { id: string, created: string, details: string, supplierCif?: string }

export class AnafError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'AnafError'
    this.status = status
  }
}

const oauth = 'https://logincert.anaf.ro/anaf-oauth2/v1/'
const limits = { zip: 10 * 1024 * 1024, list: 2 * 1024 * 1024, token: 64 * 1024 }

const invalid = () => new AnafError(502, 'ANAF a trimis un răspuns neașteptat. Încearcă din nou.')
const unauthorized = () => new AnafError(401, 'Autorizarea ANAF nu mai este valabilă. Reconectează contul SPV.')
const forbidden = () => new AnafError(403, 'Verifică drepturile certificatului în SPV pentru acest CIF.')
const throttled = () => new AnafError(429, 'Ai atins limita de solicitări ANAF. Încearcă mai târziu.')
const tooMany = () => new AnafError(413, 'Lista de facturi este prea mare. Alege un interval mai scurt.')

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function json(bytes: Uint8Array) {
  let value: unknown
  try { value = JSON.parse(new TextDecoder().decode(bytes)) } catch { throw invalid() }
  if (!isObject(value)) throw invalid()
  return value
}

function normalized(value: unknown) {
  return typeof value === 'string' ? value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase() : ''
}

// ANAF can report application errors inside a successful HTTP response.
// Never pass upstream text, request URLs, tokens or certificate data to the UI.
function rejectError(value: unknown) {
  const reason = normalized(value)
  if (!reason) return
  if (/invalid_grant|invalid_token|token.*(expirat|invalid)/.test(reason)) throw unauthorized()
  if (/drept.*spv|acces interzis|insufficient_scope/.test(reason)) throw forbidden()
  if (/paginatie|500 elemente/.test(reason)) throw tooMany()
  if (/limita.*apeluri|interogari.*cursul zilei/.test(reason)) throw throttled()
  if (reason.includes('nu mai poate fi descarcat')) {
    throw new AnafError(410, 'Factura nu mai este disponibilă pentru descărcare din SPV.')
  }
  throw invalid()
}

async function request(url: URL, init: RequestInit, kind: keyof typeof limits): Promise<Uint8Array> {
  const signal = AbortSignal.timeout(20_000)
  try {
    const response = await fetch(url, { ...init, signal, redirect: 'error', cache: 'no-store' })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 401 || response.headers.get('www-authenticate')?.includes('invalid_token')
        || (kind === 'token' && response.status === 400)) throw unauthorized()
      if (response.status === 403) throw forbidden()
      if (response.status === 429) throw throttled()
      if (response.status === 400) throw new AnafError(400, 'ANAF a respins cererea. Verifică datele introduse.')
      throw invalid()
    }

    if (!response.body) throw invalid()
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    // Measure the actual decoded stream even when Content-Length is absent.
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limits[kind]) {
        await reader.cancel()
        if (kind === 'list') throw tooMany()
        if (kind === 'zip') throw new AnafError(413, 'Arhiva facturii depășește 10 MiB.')
        throw invalid()
      }
      chunks.push(value)
    }
    return Buffer.concat(chunks, size)
  } catch (reason) {
    if (reason instanceof AnafError) throw reason
    if (signal.aborted) throw new AnafError(504, 'ANAF nu a răspuns la timp. Încearcă din nou.')
    throw new AnafError(502, 'Conexiunea cu ANAF nu a reușit. Încearcă din nou.')
  }
}

export function authorizeUrl(config: Config, state: string): string {
  if (!state) throw new AnafError(400, 'Reîncepe conectarea la ANAF.')
  const url = new URL('authorize', oauth)
  url.search = new URLSearchParams({
    client_id: config.clientId, response_type: 'code', redirect_uri: config.redirectUri,
    token_content_type: 'jwt', state,
  }).toString()
  return url.href
}

async function token(config: Config, fields: Record<string, string>): Promise<Tokens> {
  const credentials = Buffer.from(config.clientId + ':' + config.clientSecret).toString('base64')
  const data = json(await request(new URL('token', oauth), {
    method: 'POST',
    headers: { Authorization: 'Basic ' + credentials, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
  }, 'token'))
  rejectError(data.error ?? data.eroare)
  const { access_token: access, refresh_token: refresh } = data
  if (typeof access !== 'string' || !access || typeof refresh !== 'string' || !refresh) throw invalid()

  // The JWT expiry is a scheduling hint only. ANAF verifies the signature.
  const lifetime = Number(data.expires_in ?? 90 * 86400)
  if (!Number.isFinite(lifetime) || lifetime <= 0) throw invalid()
  let expiresAt = Date.now() + Math.min(lifetime, 90 * 86400) * 1000
  const segments = access.split('.')
  if (segments.length === 3) {
    const claim = json(Buffer.from(segments[1], 'base64url')).exp
    if (typeof claim === 'number') expiresAt = Math.min(expiresAt, claim * 1000)
  }
  if (expiresAt <= Date.now()) throw unauthorized()
  return { access, refresh, expiresAt }
}

export function exchange(config: Config, code: string): Promise<Tokens> {
  return token(config, {
    grant_type: 'authorization_code', code, redirect_uri: config.redirectUri, token_content_type: 'jwt',
  })
}

export function renew(config: Config, tokens: Tokens): Promise<Tokens> {
  return token(config, { grant_type: 'refresh_token', refresh_token: tokens.refresh })
}

function resource(config: Config, tokens: Tokens, endpoint: 'listaMesajeFactura' | 'descarcare',
  params: Record<string, string>) {
  if (tokens.expiresAt <= Date.now()) throw unauthorized()
  const base = config.environment === 'prod'
    ? 'https://api.anaf.ro/prod/FCTEL/rest/' : 'https://api.anaf.ro/test/FCTEL/rest/'
  const url = new URL(endpoint, base)
  url.search = new URLSearchParams(params).toString()
  return request(url, { headers: { Authorization: 'Bearer ' + tokens.access } },
    endpoint === 'descarcare' ? 'zip' : 'list')
}

function company(value: unknown) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return undefined
  const digits = String(value).trim().replace(/^RO/i, '')
  return /^[0-9]{1,13}$/.test(digits) ? digits : undefined
}

export async function incoming(config: Config, tokens: Tokens, cif: string, days: number): Promise<Message[]> {
  const buyer = company(cif)
  if (!buyer || !Number.isInteger(days) || days < 1 || days > 60) {
    throw new AnafError(400, 'Verifică CIF-ul și alege un interval între 1 și 60 de zile.')
  }
  const data = json(await resource(config, tokens, 'listaMesajeFactura', {
    cif: buyer, zile: String(days), filtru: 'P',
  }))
  if (/^nu exista mesaje in (ultimele \d+ zile|intervalul selectat)/.test(normalized(data.eroare))) return []
  rejectError(data.eroare ?? data.error)
  if (data.cui != null && company(data.cui) !== buyer) throw forbidden()
  if (!Array.isArray(data.mesaje)) throw invalid()
  if (data.mesaje.length > 500 || Number(data.numar_total_inregistrari) > data.mesaje.length
    || Number(data.numar_total_pagini) > 1) throw tooMany()

  const result: Message[] = []
  for (const row of data.mesaje) {
    if (!isObject(row)) throw invalid()
    if (normalized(row.tip) !== 'factura primita' || company(row.cif) !== buyer) continue
    if (typeof row.data_creare !== 'string' || typeof row.detalii !== 'string'
      || (typeof row.id !== 'string' && !Number.isSafeInteger(row.id)) || !/^\d{1,32}$/.test(String(row.id))) {
      throw invalid()
    }
    const details = row.detalii
    const supplierCif = company(row.cif_emitent)
      ?? company(/(?:cif_emitent|in numele cif)\s*=\s*(\d+)/.exec(normalized(details))?.[1])
    result.push({ id: String(row.id), created: row.data_creare, details, supplierCif })
  }
  return result
}

export async function download(config: Config, tokens: Tokens, id: string): Promise<Uint8Array> {
  if (!/^\d{1,32}$/.test(id)) throw new AnafError(400, 'Identificatorul facturii nu este valid.')
  const bytes = await resource(config, tokens, 'descarcare', { id })
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4) return bytes
  if (bytes.byteLength <= limits.token) {
    const info = json(bytes)
    rejectError(info.eroare ?? info.error)
  }
  throw invalid()
}
