// Local MCP Apps development host. Each page owns a separate stdio session.
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const host = '127.0.0.1:5189'
const origin = 'http://' + host
const pages = new Map()
const csv = readFileSync(new URL('../../docs/examples/reception.csv', import.meta.url), 'utf8')
const ubl = readFileSync(new URL('../../docs/examples/reception.xml', import.meta.url), 'utf8')
const extracted = JSON.stringify({
  supplier: 'Moara Demo', number: 'FV-23', issued_on: '2026-01-11', currency: 'RON',
  lines: [{ name: 'Lapte', quantity: 500, unit: 'ml', net: 4.25 }], total_net_lei: 4.25,
  uncertainties: ['Verifică numărul de pe pagină.'],
}, null, 2)
const script = readFileSync(new URL('preview-host.js', import.meta.url))
const uri = 'ui://dinevo/operatiuni-v1.html'

async function open(page) {
  const client = page.client = new Client({ name: 'dinevo-preview', version: '1.0' }, {
    capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
  })
  await client.connect(new StdioClientTransport({
    command: process.execPath, cwd: fileURLToPath(new URL('../../', import.meta.url)),
    args: ['--import', 'tsx', 'tools/dinevo-mcp/main.ts', '--preview'],
  }))
  const resource = await client.readResource({ uri })
  const html = resource.contents.find(item => item.uri === uri)?.text
  if (!html) throw new Error()
  return { html, csv, ubl, extracted, ...await session(client) }
}

async function session(client) {
  const { structuredContent } = await client.callTool({ name: 'dinevo_session', arguments: {} })
  const local = new URL(structuredContent.local)
  if (local.protocol !== 'http:' || local.hostname !== '127.0.0.1') throw new Error()
  const { authenticated, venues } = structuredContent.result
  return { local, authenticated, venues: venues.filter(v => v.role === 'admin') }
}

function close(id) {
  const page = pages.get(id)
  if (!page) return
  clearTimeout(page.timer)
  pages.delete(id)
  return page.client?.close()
}

const server = createServer(async (req, res) => {
  const { headers, method, url } = req
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-src 'self'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'")
  if (headers.host !== host || (headers.origin && headers.origin !== origin)) return res.writeHead(403).end()
  if (method === 'GET' && url === '/preview-host.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(script)
  if (method === 'GET' && url === '/') {
    if (headers['sec-fetch-dest'] && !['document', 'empty'].includes(headers['sec-fetch-dest'])) return res.writeHead(403).end()
    if (pages.size >= 6) return res.writeHead(429).end()
    const id = randomUUID()
    pages.set(id, { timer: setTimeout(() => close(id), 15 * 60_000) })
    return res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' }).end(view(id))
  }
  const id = headers['x-dinevo-preview']
  const page = pages.get(id)
  if (!page || method !== 'POST' || headers.origin !== origin || headers['content-type'] !== 'application/json') {
    return res.writeHead(403).end()
  }
  page.timer.refresh()
  res.setHeader('Content-Type', 'application/json')
  try {
    if (url === '/open' && !page.client) return res.end(JSON.stringify(await open(page)))
    if (url === '/close') {
      await close(id)
      return res.writeHead(204).end()
    }
    if (url === '/session') return res.end(JSON.stringify(await session(page.client)))
    if (url !== '/tool') return res.writeHead(404).end()
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 3 * 1024 * 1024) return res.writeHead(413).end()
      chunks.push(chunk)
    }
    const { name, arguments: args } = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!['receive_invoice', 'confirm_action'].includes(name) || args?.source?.file !== undefined) {
      return res.writeHead(403).end()
    }
    if (name === 'confirm_action' && args?.proposal !== page.current) return res.writeHead(409).end()
    const result = await page.client.callTool({ name, arguments: args })
    page.current = result.structuredContent?.status === 'review' ? result.structuredContent.proposal : undefined
    res.end(JSON.stringify(result))
  } catch {
    res.writeHead(502).end()
  }
})
server.listen(5189, '127.0.0.1', () => console.log('Previzualizare MCP Apps ·', origin))
for (const event of ['SIGINT', 'SIGTERM']) process.once(event, async () => {
  server.close()
  await Promise.all([...pages.keys()].map(close))
})

function view(id) {
  return `<!doctype html><html lang="ro"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="preview" content="${id}">
  <title>Recepție · Previzualizare locală dinevo.ro</title>
  <style>
    body{color:#171b36;background:#f9f8f1;font:1rem/1.5 system-ui;margin:1.5rem auto;padding:0 1rem;max-width:48rem}
    h1{font-size:clamp(1.45rem,4vw,2rem);letter-spacing:-.04em;margin:.5rem 0 1.25rem}
    strong{color:#2939cb;font-size:.95rem} a{color:#2939cb;font-weight:650} summary{font-weight:650;cursor:pointer}
    details{padding:1rem;margin:1.25rem 0;border:1px solid #deddd1;background:white;border-radius:1rem}
    #refresh{background:transparent;color:#2939cb;font-size:.93rem} input,textarea,select,button{box-sizing:border-box;font:inherit;padding:.6rem;border:1px solid #84879a;border-radius:.6rem;background:white;color:inherit}
    label,textarea,select,iframe{display:block;width:100%;margin:.5rem 0} textarea{font:1rem/1.5 monospace;resize:vertical}
    button{border:0;background:#2939cb;color:white;font-weight:650;cursor:pointer;padding:.75rem 1rem}
    button:disabled{opacity:.55;cursor:default} iframe{border:0;background:white;min-height:8rem;border-radius:.6rem} [hidden]{display:none}
  </style>
  <main>
    <strong>dinevo.ro · Previzualizare locală MCP Apps</strong>
    <h1>Recepție de marfă</h1>
    <a id="login" target="_blank" rel="noopener noreferrer" hidden>Conectează contul local ↗</a>
    <button id="refresh" hidden>Actualizează locațiile</button>
    <details open hidden>
      <summary>Datele facturii</summary>
    <form>
      <label>Locație<select></select></label>
      <label>Exemplu<select id="format"><option value="csv">CSV · FV-21</option>
        <option value="ubl">XML UBL · FV-22</option><option value="extracted">Date extrase · FV-23</option></select></label>
      <label>Factură demonstrativă<textarea rows="6" required spellcheck="false"></textarea></label>
      <button disabled>Verifică factura</button>
    </form></details>
    <p role="status">Pornesc sesiunea locală…</p>
    <iframe title="Recepție dinevo.ro" sandbox="allow-scripts" hidden></iframe>
  </main>
  <script type="module" src="/preview-host.js"></script></html>`
}
