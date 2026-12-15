// Minimal MCP Apps bridge for the local invoice resource only.
const find = selector => document.querySelector(selector)
const frame = find('iframe')
const login = find('#login')
const status = find('[role=status]')
const form = find('form')
const select = find('select')
const format = find('#format')
const details = find('details')
const submit = find('form button')
const refresh = find('#refresh')
const headers = { 'content-type': 'application/json', 'x-dinevo-preview': find('meta[name=preview]').content }

async function post(path, body = {}) {
  const response = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body) })
  if (!response.ok) throw new Error()
  return response.json()
}

function update({ local, authenticated, venues }) {
  login.href = local
  login.hidden = false
  refresh.hidden = false
  login.textContent = authenticated ? 'Contul sesiunii ↗' : 'Conectează contul local ↗'
  details.hidden = !venues.length
  if (!venues.length) frame.hidden = true
  const previous = select.value
  select.replaceChildren(...venues.map(v => new Option(v.name + ' · ' + v.slug, v.slug)))
  if (venues.length > 1) {
    select.prepend(new Option('Aleg în componentă', ''))
    select.value = venues.some(v => v.slug === previous) ? previous : ''
  }
  status.textContent = !authenticated ? 'Deschide conectarea, alege „Creează un local fictiv cu două ingrediente” și revino aici. Poți folosi și un cont local de administrator.'
    : !venues.length ? 'Contul nu administrează nicio locație.' : ''
}

function failure() {
  details.hidden = frame.hidden = true
  status.textContent = 'Sesiune indisponibilă. Verifică aplicația locală și reîncarcă pagina.'
}

function send(payload) {
  // A sandboxed srcdoc has an opaque origin, so the target must be "*".
  frame.contentWindow.postMessage({ jsonrpc: '2.0', ...payload }, '*')
}

window.addEventListener('message', async event => {
  if (event.source !== frame.contentWindow || event.origin !== 'null' || event.data?.jsonrpc !== '2.0') return
  const { id, method, params } = event.data
  if (method === 'ui/initialize') {
    send({ id, result: {
      protocolVersion: '2026-01-26', hostInfo: { name: 'dinevo-preview', version: '1.0' },
      hostCapabilities: { serverTools: {} },
      hostContext: { locale: 'ro-RO', timeZone: 'Europe/Bucharest', theme: 'light', displayMode: 'inline' },
    } })
  } else if (method === 'ui/notifications/initialized') {
    submit.disabled = false
  } else if (method === 'ui/notifications/size-changed' && Number.isFinite(params?.height)) {
    frame.height = String(Math.max(128, Math.min(8000, Math.ceil(params.height))))
  } else if (!frame.hidden && method === 'tools/call' && ['receive_invoice', 'confirm_action'].includes(params?.name)) {
    try {
      send({ id, result: await post('/tool', params) })
    } catch {
      send({ id, error: { code: -32603, message: 'Rezultat necunoscut. Verifică stocul înainte de a continua.' } })
    }
  } else if (id !== undefined) {
    send({ id, error: { code: -32601, message: 'Metodă indisponibilă în previzualizare.' } })
  }
})

form.addEventListener('input', () => { frame.hidden = true })
form.addEventListener('submit', async event => {
  event.preventDefault()
  submit.disabled = true
  frame.hidden = true
  status.textContent = 'Verific factura…'
  try {
    const text = find('textarea').value
    let source
    try { source = format.value === 'extracted' ? JSON.parse(text) : { [format.value]: text } }
    catch { status.textContent = 'Verifică structura JSON a datelor extrase.'; return }
    const args = { slug: select.value || undefined, source }
    const result = await post('/tool', { name: 'receive_invoice', arguments: args })
    if (result.isError) {
      status.textContent = result.content?.[0]?.text || 'Verifică factura și accesul la locație.'
      return
    }
    details.open = false
    status.textContent = ''
    frame.hidden = false
    send({ method: 'ui/notifications/tool-input', params: { arguments: args } })
    send({ method: 'ui/notifications/tool-result', params: result })
    frame.focus()
  } catch {
    failure()
  } finally {
    submit.disabled = false
  }
})

window.addEventListener('pagehide', event => {
  if (!event.persisted) void fetch('/close', { method: 'POST', headers, keepalive: true }).catch(() => {})
})
try {
  const boot = await post('/open')
  find('textarea').value = boot.csv
  format.addEventListener('change', () => { find('textarea').value = boot[format.value] })
  frame.srcdoc = boot.html
  update(boot)
  refresh.addEventListener('click', async () => {
    refresh.disabled = true
    try { update(await post('/session')) } catch { failure() }
    finally { refresh.disabled = false }
  })
  window.addEventListener('focus', () => { if (details.hidden) refresh.click() })
} catch {
  failure()
}
