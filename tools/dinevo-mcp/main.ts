import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js'
import { configuration } from './local.mjs'
import { server } from './mcp'
import { body, portal } from './portal'
import { Session } from './session'

const http = process.argv.includes('--http')
const sessions = new Map<string, Session>()
const transports = new Map<string, StreamableHTTPServerTransport>()
const connections = new Map<Session, StreamableHTTPServerTransport>()
const config = (() => {
  try { return configuration() }
  catch { throw new Error('Pornește mai întâi npm run chat:local.') }
})()
let host: string

function createSession() {
  // A display route is distinct from the private MCP session id and browser cookie.
  const path = '/cont/' + randomUUID().slice(0, 12)
  const session = new Session('http://' + host + path, config, !http && process.argv.includes('--preview'))
  sessions.set(path, session)
  return session
}

const listener = createServer(async (req, res) => {
  res.setHeader('cache-control', 'no-store')
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
    return res.writeHead(403).end()
  }
  try {
    const session = sessions.get(req.url ?? '')
    if (session) return await portal(session, req, res)
    if (!http || req.url !== '/mcp') return res.writeHead(404).end()
    const id = req.headers['mcp-session-id']
    const parsed = req.method === 'POST' ? JSON.parse((await body(req, 5 * 1024 * 1024)).toString('utf8')) : undefined
    if (typeof id === 'string') {
      const transport = transports.get(id)
      if (!transport) return res.writeHead(404).end()
      return await transport.handleRequest(req, res, parsed)
    }
    if (!isInitializeRequest(parsed)) return res.writeHead(400).end()
    if (sessions.size >= 24) return res.writeHead(429).end()
    const owner = createSession()
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: randomUUID, enableJsonResponse: true,
      onsessioninitialized: id => { transports.set(id, transport) },
    })
    const mcp = server(owner)
    connections.set(owner, transport)
    mcp.server.onclose = () => {
      connections.delete(owner)
      if (transport.sessionId) transports.delete(transport.sessionId)
      sessions.delete(new URL(owner.local).pathname)
      owner.close()
    }
    await mcp.connect(transport)
    await transport.handleRequest(req, res, parsed)
    if (!transport.sessionId) await transport.close()
  } catch {
    if (!res.headersSent) res.writeHead(400)
    res.end()
  }
})

listener.listen(http ? 5190 : 0, '127.0.0.1', async () => {
  const address = listener.address()
  if (!address || typeof address === 'string') throw new Error('Port local indisponibil.')
  host = '127.0.0.1:' + address.port
  if (http) {
    console.error('dinevo MCP · http://' + host + '/mcp')
  } else {
    const session = createSession()
    const mcp = server(session)
    mcp.server.onclose = () => { session.close(); listener.close() }
    process.stdin.once('end', () => void mcp.close())
    await mcp.connect(new StdioServerTransport())
  }
})

setInterval(() => {
  for (const [path, session] of sessions) {
    if (Date.now() - session.touched > 30 * 60_000 || session.closed) {
      session.close()
      sessions.delete(path)
      void connections.get(session)?.close()
    }
  }
}, 60000).unref()
