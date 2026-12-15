import type { IncomingMessage, ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'
import { createMenu } from '../../src/features/auth/api'
import { addIngredient } from '../../src/features/inventory/api'
import { money, qty } from '../../src/features/inventory/model'
import { message, origin, type Session } from './session'

const MiB = 1024 * 1024
export async function body(req: IncomingMessage, limit: number) {
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > limit) throw new Error('Cerere prea mare.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function escape(value: unknown) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
}

function details(state: NonNullable<Session['latest']>) {
  const raw = JSON.stringify(state.result ?? state.preview, null, 2)
  if (!raw) return ''
  const technical = '<pre>' + escape(raw) + '</pre>'
  if (state.action !== 'receive_invoice' || !state.preview) return technical
  const invoice = state.preview as {
    supplier: string, number: string, issued_on: string, total_net_bani: number, warnings: string[],
    lines: { ingredient: string, quantity: number, unit: string, unit_bani: number, net_bani: number }[],
  }
  const stock = (state.result as { stock?: { ingredient: string, stock: number, unit: string }[] } | undefined)?.stock
  return `<h2>Factura ${escape(invoice.number)} · ${escape(invoice.supplier)}</h2>
    <p>Data emiterii · ${escape(invoice.issued_on)}</p>
    ${invoice.lines.map(line => `<p><strong>${escape(line.ingredient)}</strong> · ${qty(line.quantity)} ${escape(line.unit)}
      × ${money(line.unit_bani)} = ${money(line.net_bani)}</p>`).join('')}
    <b>Total fără TVA · ${money(invoice.total_net_bani)}</b>
    ${invoice.warnings.map(w => '<p>' + escape(w) + '</p>').join('')}
    ${stock ? '<h2>Stoc actual</h2>' + stock.map(line => `<p>${escape(line.ingredient)} · ${qty(line.stock)} ${escape(line.unit)}</p>`).join('') : ''}
    <details><summary>Detaliile recepției</summary>${technical}</details>`
}

function page(session: Session, flash = '') {
  const form = (content: string, upload = false) => `<form method="post" ${upload ? 'enctype="multipart/form-data"' : ''}>
    <input type="hidden" name="csrf" value="${session.csrf}">${content}</form>`
  const state = session.latest
  const review = state ? `<section><h2>${escape(state.location?.name ?? 'Cont')} · ${state.action === 'receive_invoice' ? 'Recepție' : escape(state.action)}</h2>
    <p>${escape(state.location?.organization ?? '')} ${escape(state.location?.slug ?? '')}</p>
    <p>${escape(state.message)}</p>
    ${details(state)}
    ${state.status === 'review' ? form(`<input type="hidden" name="proposal" value="${state.proposal}">
      ${state.action === 'join_visit' ? '<label>PIN-ul vizitei<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" required></label>' : ''}
      <button name="action" value="confirm">${state.action === 'receive_invoice' ? 'Confirmă recepția' : 'Confirmă operațiunea #' + state.proposal}</button>
      <button class="secondary" name="action" value="cancel" formnovalidate>Anulează</button>`) : ''}
    </section>` : ''
  const invitation = session.invitation
  session.invitation = undefined
  return `<!doctype html><html lang="ro"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Conexiune locală · dinevo.ro</title><style>
    *{box-sizing:border-box}body{margin:0 auto;padding:24px 16px;max-width:670px;font:1rem/1.5 system-ui;background:#f9f8f1;color:#171b36}
    section,form,pre{display:grid;gap:12px}section{margin:16px 0;background:white;padding:20px;border-radius:16px}
    h1,h2,p{margin:0;overflow-wrap:anywhere}h2{font-size:1.2rem}h1{font-size:1.6rem;letter-spacing:-.03em}
    input,button{display:block;width:100%;min-width:0;font:inherit;border:1px solid #84879a;border-radius:10px;padding:10px}
    button{font-weight:600;cursor:pointer;background:#2939cb;color:white;border:0}button:hover{background:#1d299f}
    .secondary{background:#eef0fb;color:#171b36}.secondary:hover{background:#dfe0e9}pre{display:block;white-space:pre-wrap;overflow-wrap:anywhere;
    background:#f6f7fc;padding:12px;font-size:.9rem}b{color:#2939cb}a{color:#2939cb}*:focus-visible{outline:3px solid #2939cb;outline-offset:3px}
    </style><main><b>dinevo.ro</b><h1>Conexiune locală</h1>
    ${flash ? '<section role="status">' + escape(flash) + '</section>' : ''}
    ${!session.browser ? `<section><p>Continuă doar dacă tu ai cerut conectarea acestui client MCP.
    Acesta va putea consulta datele permise contului. Folosește numai date fictive.</p>
    ${session.demo ? form('<button name="action" value="demo">Creează un local fictiv cu două ingrediente</button><small>Adaugă un cont demonstrativ în baza izolată. Revino în fila de previzualizare după conectare.</small>') : ''}
    ${form(`<label>E-mail<input type="email" name="email" autocomplete="username" required></label>
    <label>Parolă<input type="password" name="password" autocomplete="current-password" minlength="10" required></label>
    <button name="action" value="login">Conectează contul local</button>
    <button class="secondary" name="action" value="register">Creează un cont local și conectează-l</button>
    <button class="secondary" name="action" value="guest" formnovalidate>Continuă ca oaspete</button>`)}</section>`
      : `<p>${session.authenticated ? 'Cont conectat' : 'Oaspete'} · <a href="${session.local}">Actualizează propunerea</a></p>
      ${invitation ? '<section><h2>Invitație de unică folosință</h2><p>Copiază acum linkul. Nu îl trimite în conversație.</p><pre>' +
        escape(origin + '/servire#invitatie=' + invitation) + '</pre></section>' : ''}
      ${review}
      <section><h2>Fișiere pentru această sesiune</h2><p>Încarcă CSV, XML UBL, livrări JSON sau fotografii pentru catalog și plan.
      În conversație indică numele fișierului. Fișierele rămân în memorie până la deconectare.</p>
      <p>${escape([...session.files.keys()].join(' · '))}</p>
      ${form('<input aria-label="Fișier" type="file" name="file" required><button name="action" value="upload">Adaugă fișierul</button>', true)}</section>
      ${session.authenticated ? '<section><h2>Invitație de ospătar</h2>' + form('<label>Codul primit<input type="password" name="invite" required pattern="[a-fA-F0-9]{32}"></label><button name="action" value="invite">Pregătește codul pentru înscriere</button>') + '</section>' : ''}
      ${form('<button class="secondary" name="action" value="logout">Deconectează sesiunea</button>')}`}
    </main></html>`
}

export async function portal(session: Session, req: IncomingMessage, res: ServerResponse) {
  res.setHeader('content-type', 'text/html;charset=utf-8')
  res.setHeader('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
  res.setHeader('referrer-policy', 'same-origin')
  res.setHeader('x-content-type-options', 'nosniff')
  if (session.closed) return res.writeHead(410).end('Sesiune închisă.')
  const authorized = () => !session.browser || req.headers.cookie?.split('; ').includes('dinevo=' + session.cookie)
  if (!authorized()) {
    return res.writeHead(403).end('Conexiunea este asociată altui browser.')
  }
  if (req.method === 'GET') {
    try {
      return res.end(await session.run(async () => {
        if (session.latest?.proposal) await session.result(session.latest.proposal)
        return page(session)
      }))
    } catch (e) {
      return res.writeHead(403).end(escape(message(e)))
    }
  }
  if (req.method !== 'POST' || req.headers.origin !== new URL(session.local).origin) return res.writeHead(403).end()
  const data = await body(req, 21 * MiB)
  const fields = await new Request(session.local, { method: 'POST', headers: { 'Content-Type': req.headers['content-type'] ?? '' },
    body: new Uint8Array(data) }).formData()
  const field = (name: string) => String(fields.get(name) ?? '')
  if (!authorized() || field('csrf') !== session.csrf) return res.writeHead(403).end()
  const action = field('action')
  try {
    await session.run(async () => {
      if (!session.browser) {
        if (session.demo && action === 'demo') {
          await session.connect(randomUUID() + '@example.com', randomUUID(), true)
          const slug = await createMenu('Bistroul din Parc')
          await addIngredient(slug, 'Lapte', 'l', 0, 0)
          await addIngredient(slug, 'Cafea boabe', 'kg', 0, 0)
        } else {
          const email = field('email').trim()
          if (action !== 'guest' && (!['login','register'].includes(action) || !email)) throw new Error('Verifică adresa.')
          await session.connect(action === 'guest' ? '' : email, field('password'), action === 'register')
        }
        res.setHeader('set-cookie', 'dinevo=' + session.cookie + '; HttpOnly; SameSite=Lax; Path=' + new URL(session.local).pathname)
      } else if (action === 'upload') {
        const file = fields.get('file')
        const used = [...session.files.values()].reduce((sum, f) => sum + f.size, 0)
        if (!(file instanceof File) || !/^[^\\/:]{1,245}\.(csv|xml|json|png|jpe?g|avif|webp|heic|heif)$/i.test(file.name)
          || (/\.json$/i.test(file.name) && file.size > 65536)
          || (/\.(csv|xml)$/i.test(file.name) && file.size > 2 * MiB)
          || !file.size || file.size > 20 * MiB || used + file.size > 60 * MiB) {
          throw new Error('Alege CSV sau XML de cel mult 2 MiB, JSON de 64 KiB ori fotografie de 20 MiB. Limita sesiunii este de 60 MiB.')
        }
        session.files.set(file.name, file)
      } else if (action === 'invite' && /^[a-f0-9]{32}$/i.test(field('invite'))) {
        session.invite = field('invite')
      } else if (action === 'confirm' || action === 'cancel') {
        await session.decide(Number(field('proposal')), action === 'confirm', { browser: true, pin: field('pin') })
      } else if (action === 'logout') {
        session.close()
      } else throw new Error('Acțiune necunoscută.')
    })
    if (session.closed) return res.end('Sesiune închisă. Reconectează clientul MCP pentru o sesiune nouă.')
    res.writeHead(303, { location: session.local }).end()
  } catch (e) {
    if (!authorized()) return res.writeHead(403).end()
    if (session.browser) return res.writeHead(400).end(escape(message(e)))
    res.writeHead(400).end(page(session, message(e)))
  }
}
