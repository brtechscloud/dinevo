import { execFileSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { createServer } from 'node:https'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isAbsolute, relative } from 'node:path'
import { loadEnv, type Plugin } from 'vite'
import { AnafError, download, incoming, type Config } from './anaf.ts'
import { administrator, sessions } from './session.ts'

const origin = 'http://127.0.0.1:5178'
const callback = 'https://127.0.0.1:5180/api/spv/callback'
const prefix = '/api/spv/'

function json(res: ServerResponse, payload: unknown, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(payload))
}

function failure(res: ServerResponse, error: unknown) {
  if (error instanceof AnafError) return json(res, { error: error.message }, error.status)
  json(res, { error: 'Nu am putut comunica cu serviciul de facturi.' }, 502)
}

function protect(res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
}

async function parameters(req: IncomingMessage) {
  const invalid = new AnafError(400, 'Datele cererii sunt incorecte.')
  if (req.method !== 'POST' || req.headers.host !== new URL(origin).host ||
    req.headers.origin !== origin || !req.headers['content-type']?.startsWith('application/json')) {
    throw new AnafError(403, 'Deschide Gestiune de pe serverul local al echipei.')
  }
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > 2048) throw invalid
    chunks.push(chunk)
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString())
    if (typeof data.slug === 'string') return data as Record<string, unknown> & { slug: string }
  } catch { /* Treat malformed JSON like any other invalid input. */ }
  throw invalid
}

// Vite serves files inside its root during development. Keep TLS material outside it.
function credential(root: string, file: string) {
  if (!isAbsolute(file)) throw new Error('Expected absolute path')
  const path = realpathSync(file)
  const rel = relative(realpathSync(root), path)
  if (!isAbsolute(rel) && !/^\.\.([\\/]|$)/.test(rel)) throw new Error('Expected external file')
  return readFileSync(path)
}

function proofSecret() {
  try {
    const secret = execFileSync('docker', [
      'exec', 'supabase_db_qr-menu', 'psql', '-U', 'postgres', '-At', '-c',
      'select secret from qr_service.spv_local_key',
    ], { encoding: 'utf8', stdio: 'pipe', windowsHide: true, timeout: 5000 }).trim()
    if (/^[0-9a-f]{64}$/i.test(secret)) return secret
  } catch { /* Child process errors can contain captured output. */ }
  console.warn('SPV · Nu am putut inițializa accesul la facturile de producție.')
  return undefined
}

function listen(config: Config, flow: ReturnType<typeof sessions>, root: string, env: Record<string, string>) {
  const server = createServer({
    cert: credential(root, env.ANAF_TLS_CERT),
    key: credential(root, env.ANAF_TLS_KEY),
  }, async (req, res) => {
    protect(res)
    const url = URL.parse(req.url ?? '/', config.redirectUri)
    if (!url || req.method !== 'GET' || req.headers.host !== url.host || url.origin + url.pathname !== config.redirectUri) {
      res.writeHead(404).end()
      return
    }
    try {
      const location = await flow.finish(req, res, url.searchParams)
      res.writeHead(303, { Location: location }).end()
    } catch (reason) { failure(res, reason) }
  })
  server.on('error', () => console.warn('SPV · Portul HTTPS 5180 nu este disponibil.'))
  return server.listen(5180, '127.0.0.1')
}

export function spvPlugin(): Plugin {
  return {
    name: 'dinevo-local-spv',
    apply: 'serve',
    configureServer(server) {
      const { root, mode } = server.config
      if (mode !== 'development' || server.config.server.host !== '127.0.0.1' || server.config.server.port !== 5178) return
      const { VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY: apiKey } = server.config.env
      if (VITE_SUPABASE_URL !== 'http://127.0.0.1:45321' || !apiKey) return
      const env = loadEnv(mode, root, 'ANAF_')
      const config: Config = {
        clientId: env.ANAF_CLIENT_ID, clientSecret: env.ANAF_CLIENT_SECRET,
        environment: env.ANAF_ENVIRONMENT === 'prod' ? 'prod' : 'test', redirectUri: callback,
      }
      const flow = sessions(config)
      let listener: ReturnType<typeof listen> | undefined
      let secret: string | undefined
      if (config.clientId && config.clientSecret && env.ANAF_TLS_CERT && env.ANAF_TLS_KEY) {
        try {
          listener = listen(config, flow, root, env)
          if (config.environment === 'prod') {
            listener.once('listening', () => {
              secret = proofSecret()
              if (!secret) listener?.close()
            })
          }
        } catch {
          console.warn('SPV · Verifică certificatul HTTPS local și cheia lui din afara proiectului.')
        }
      }
      const cleanup = setInterval(flow.expire, 60_000)
      cleanup.unref()
      server.httpServer?.once('close', () => {
        clearInterval(cleanup)
        listener?.close()
        secret = undefined
      })

      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith(prefix)) return next()
        protect(res)
        try {
          const action = req.url.slice(prefix.length)
          const data = await parameters(req)
          const user = await administrator(req, data.slug, apiKey)
          flow.expire()
          const configured = !!listener?.listening && (config.environment === 'test' || !!secret)
          const info = () => ({
            configured, environment: config.environment, cif: flow.cif(user), venueName: user.name,
            assignedCif: user.cif, company: user.company,
          })
          if (action === 'status') return json(res, info())
          if (action === 'disconnect') {
            flow.disconnect(user)
            return json(res, info())
          }
          if (!configured) throw new AnafError(503, 'Conectarea la SPV nu este configurată pe server.')
          if (action === 'connect' && typeof data.cif === 'string') {
            return json(res, { url: flow.begin(res, user, data.cif) })
          }
          if (!data.cif || data.cif !== flow.cif(user) || data.environment !== config.environment) {
            throw new AnafError(409, 'Conexiunea SPV s-a schimbat. Verifică firma selectată.')
          }
          if (action === 'inbox') {
            const messages = await flow.run(user, async (tokens, session) => {
              const list = await incoming(config, tokens, session.cif, Number(data.days))
              session.allowed = new Set(list.map(item => item.id))
              return list
            })
            return json(res, messages)
          }
          if (action === 'download') {
            const id = data.messageId
            if (typeof id !== 'string') throw new AnafError(400, 'Alege o factură primită din lista curentă.')
            const bytes = await flow.run(user, (tokens, session) => {
              if (!session.allowed.has(id)) {
                throw new AnafError(400, 'Alege o factură primită din lista curentă.')
              }
              return download(config, tokens, id)
            })
            if (config.environment === 'prod') {
              if (!secret || !user.cif) throw new AnafError(503, 'Nu am putut confirma descărcarea din SPV.')
              // Attest the source metadata only. The operator reviews invoice lines separately.
              const proof = createHmac('sha256', secret).update([user.sessionId, user.cif, id].join(':')).digest('hex')
              res.setHeader('X-SPV-Proof', proof)
            }
            res.writeHead(200, { 'Content-Type': 'application/zip' }).end(bytes)
            return
          }
          throw new AnafError(400, 'Operațiune SPV necunoscută.')
        } catch (reason) { failure(res, reason) }
      })
    },
  }
}
