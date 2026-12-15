import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { AnafError, authorizeUrl, exchange, renew, type Config, type Tokens } from './anaf.ts'

export type Identity = {
  key: string
  slug: string
  name: string
  sessionId: string
  cif: string | null
  company: string | null
}
type Pending = { state: string, identity: Identity, cif: string, deadline: number }
type Connection = {
  cif: string
  until: number
  tokens: Tokens
  refresh?: Promise<Tokens>
  allowed: Set<string>
}

export async function administrator(req: IncomingMessage, slug: string, apiKey: string): Promise<Identity> {
  const bearer = req.headers.authorization
  if (!bearer?.startsWith('Bearer ') || !/^[a-z0-9-]{1,100}$/.test(slug)) {
    throw new AnafError(401, 'Autentifică-te din nou pentru acces la facturi.')
  }
  // PostgREST verifies the bearer. The RPC checks the live session, ownership
  // and current company assignment on each request, including downloads.
  const response = await fetch('http://127.0.0.1:45321/rest/v1/rpc/spv_context', {
    method: 'POST', headers: { apikey: apiKey, Authorization: bearer, 'Content-Type': 'application/json' },
    body: JSON.stringify({ venue_slug: slug }), redirect: 'error', signal: AbortSignal.timeout(6000),
  })
  if (response.status === 401) throw new AnafError(401, 'Autentifică-te din nou pentru acces la facturi.')
  if (response.status === 403) throw new AnafError(403, 'Nu ai acces la facturile acestei locații.')
  if (!response.ok) throw new AnafError(502, 'Nu am putut verifica sesiunea dinevo.ro.')
  const venue = await response.json()
  if (!venue || typeof venue.name !== 'string'
    || (venue.cif !== null && (typeof venue.cif !== 'string' || !/^[1-9][0-9]{1,9}$/.test(venue.cif)))
    || (venue.company !== null && typeof venue.company !== 'string')) {
    throw new AnafError(502, 'Nu am putut verifica firma acestei locații.')
  }
  // Use only signed claims, and only after validation. A token refresh keeps the session id.
  const { sub, session_id } = JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString())
  if (typeof sub !== 'string' || !sub || typeof session_id !== 'string' || !session_id) {
    throw new AnafError(401, 'Autentifică-te din nou.')
  }
  const key = createHash('sha256').update(JSON.stringify([sub, session_id, venue.cif ?? slug])).digest('hex')
  return { key, slug, name: venue.name, sessionId: session_id, cif: venue.cif, company: venue.company }
}

const random = () => randomBytes(32).toString('hex')
const cookie = 'dv_spv_login'
const sessionMs = 8 * 60 * 60 * 1000

// One local process. Secrets and bearer tokens are never written to disk or sent to Vite clients.
export function sessions(config: Config) {
  const pending = new Map<string, Pending>()
  const connected = new Map<string, Connection>()

  function expire() {
    const now = Date.now()
    for (const [nonce, login] of pending) if (login.deadline <= now) pending.delete(nonce)
    for (const [key, connection] of connected) if (connection.until <= now) connected.delete(key)
  }

  function disconnect(identity: Identity) {
    if (!identity.cif) return
    connected.delete(identity.key)
    for (const [nonce, login] of pending) if (login.identity.key === identity.key) pending.delete(nonce)
  }

  function begin(res: ServerResponse, identity: Identity, cif: string) {
    if (!identity.cif) throw new AnafError(409, 'Asociază locația unei firme înainte de conectarea la SPV.')
    if (cif !== identity.cif) throw new AnafError(409, 'Firma locației s-a schimbat. Verifică CIF-ul.')
    const nonce = random()
    const state = random()
    disconnect(identity)
    pending.set(nonce, { identity, cif, state, deadline: Date.now() + 600000 })
    // The local HTTPS callback uses the same loopback host, on its own port.
    res.setHeader('Set-Cookie', cookie + '=' + nonce + '; HttpOnly; SameSite=Lax; Path=/api/spv/callback; Max-Age=600')
    return authorizeUrl(config, state)
  }

  async function finish(req: IncomingMessage, res: ServerResponse, params: URLSearchParams) {
    const nonce = req.headers.cookie?.split('; ').find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1)
    const login = nonce && pending.get(nonce)
    if (!nonce || !login || login.deadline <= Date.now() || params.get('state') !== login.state) {
      throw new AnafError(400, 'Autorizarea a expirat. Reia conectarea din Gestiune.')
    }
    res.setHeader('Set-Cookie', cookie + '=; HttpOnly; SameSite=Lax; Path=/api/spv/callback; Max-Age=0')
    const code = params.get('code')
    const result = 'http://127.0.0.1:5178/servire/' + login.identity.slug + '#stoc?tab=facturi&spv='
    try {
      if (!code || params.has('error')) return result + 'cancelled'
      const tokens = await exchange(config, code)
      if (!pending.delete(nonce)) return result + 'error'
      connected.set(login.identity.key, {
        tokens, cif: login.cif, until: Date.now() + sessionMs, allowed: new Set(),
      })
      return result + 'ok'
    } catch {
      return result + 'error'
    } finally {
      pending.delete(nonce)
    }
  }

  async function run<T>(identity: Identity, task: (tokens: Tokens, connection: Connection) => Promise<T>) {
    const connection = connected.get(identity.key)
    if (!connection || connection.cif !== identity.cif) throw new AnafError(409, 'Conectează din nou firma la SPV.')
    const active = () => connected.get(identity.key) === connection && connection.until > Date.now()
    async function refresh(current: Connection) {
      current.refresh ??= renew(config, current.tokens).then(tokens => {
        current.tokens = tokens
        return tokens
      }).finally(() => { current.refresh = undefined })
      return current.refresh
    }
    try {
      const current = connection.tokens
      const tokens = current.expiresAt < Date.now() + 30000 ? await refresh(connection) : current
      let result: T
      try {
        result = await task(tokens, connection)
      } catch (reason) {
        if (!(reason instanceof AnafError) || reason.status !== 401 || !active()) throw reason
        const fresh = tokens === connection.tokens ? await refresh(connection) : connection.tokens
        result = await task(fresh, connection)
      }
      if (!active()) throw new AnafError(409, 'Conexiunea SPV s-a schimbat. Actualizează lista.')
      return result
    } catch (reason) {
      if (reason instanceof AnafError && reason.status === 401 && active()) {
        disconnect(identity)
        throw new AnafError(409, 'Accesul ANAF a expirat. Reconectează locația.')
      }
      throw reason
    }
  }

  function cif(identity: Identity) {
    const connection = connected.get(identity.key)
    if (connection && connection.cif === identity.cif) return connection.cif
  }

  return { begin, finish, run, disconnect, expire, cif }
}
