import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { LotBalance, LotWorkspace } from '../../shared/api/lots'
import { Dialog } from '../../shared/ui/Dialog'
import type { Posting } from './api'
import type { PostingState } from './usePosting'
import './stocktaking.css'

const timestamp = new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Bucharest'
})
const number = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 3 })
export const quantity = (value: number) => number.format(value)
export const delta = (value: number) => (value > 0 ? '+' : '') + quantity(value)

export function parseQuantity(raw: string): number | undefined {
  const clean = raw.trim().replace(',', '.')
  if (!/^\d{1,6}(?:\.\d{1,3})?$/.test(clean)) return
  const result = Number(clean)
  return result <= 999999.999 ? result : undefined
}

export function ingredientName(data: LotWorkspace, id: string) {
  return data.ingredients.find(item => item.id === id)?.name ?? 'Ingredient'
}

export function initialStore(data: LotWorkspace, store?: string, lot?: string, ingredient?: string) {
  return store ?? data.balances.find(b => b.lot_id === lot)?.store_id
    ?? data.balances.find(b => b.ingredient_id === ingredient && b.quantity > 0)?.store_id
    ?? data.stores.find(s => s.kind === 'kitchen')?.id ?? data.stores[0]?.id ?? ''
}

export function lotName(item: LotBalance) {
  return [item.lot_code ? 'Lot ' + item.lot_code : 'Lot fără cod', item.expires_on && 'Exp. ' + item.expires_on.split('-').reverse().join('.'),
    item.document?.split(' · ')[0], '#' + item.lot_id.slice(0, 8)]
    .filter(Boolean).join(' · ')
}

function Review({ entry, data }: { entry: Posting, data: LotWorkspace }) {
  const store = data.stores.find(item => item.id === entry.store)
  return <section className="lot-review">
    <h3>{store?.name ?? 'Gestiune'}</h3>
    <p>Motiv · {entry.reason}</p>
    <ul className="lot-lines">{entry.lines.map((line, index) => {
      const balance = data.balances.find(item => item.store_id === entry.store && item.lot_id === line.lot_id)
      const counted = 'counted_qty' in line ? line.counted_qty : line.expected_qty - line.quantity
      const difference = Math.round((counted - line.expected_qty) * 1000) / 1000
      const ingredient = data.ingredients.find(item => item.id === line.ingredient_id)
      const label = balance ? lotName(balance) : 'Lot găsit · ' + ('lot_code' in line ? line.lot_code ?? '' : '')
      return <li key={index}>
        <strong>{ingredient?.name ?? 'Ingredient'} · {label}</strong>
        <span>{quantity(line.expected_qty)} → {quantity(counted)} {ingredient?.unit} · Diferență {delta(difference)}</span>
      </li>
    })}</ul>
  </section>
}

function Changes({ state, data }: { state: PostingState, data: LotWorkspace }) {
  return <>
    <p role="status">Stocul a fost recitit. Verifică mișcările și cantitățile înainte de o nouă confirmare.</p>
    {state.changes.length ? <ul className="lot-lines">{state.changes.map(({ before, after }, index) => {
      const item = after ?? before
      if (!item) return null
      const store = data.stores.find(s => s.id === item.store_id)?.name ?? 'Gestiune'
      const movementCount = Math.max(0, (after?.revision ?? 0) - (before?.revision ?? 0))
      const movements = data.movements.filter(m => m.store_id === item.store_id && m.lot_id === item.lot_id)
        .slice(0, movementCount)
      return <li key={index}>
        <strong>{store} · {ingredientName(data, item.ingredient_id)} · {lotName(item)}</strong>
        <span>{before ? quantity(before.quantity) : 'Lot nou'} → {after ? quantity(after.quantity) : 'Indisponibil'}
          {after && ' · Rev. ' + after.revision}</span>
        {movements.map((m, n) => <small key={n}>{timestamp.format(new Date(m.recorded_at))} · {delta(m.delta)} · {m.reason}</small>)}
      </li>
    })}</ul> : <p>Nu apar diferențe de sold în ultima citire. Verifică din nou datele introduse.</p>}
    <button className="primary" onClick={state.acceptChanges}>Acceptă stocul recitit</button>
  </>
}

export function PostingDialog({ title, close, state, permission, children }: {
  title: string, close: () => void, state: PostingState, permission: 'stock', children: ReactNode
}) {
  const { workspace, phase, entry, error, reading } = state
  const heading = useRef<HTMLHeadingElement>(null)
  const previous = useRef(phase)
  useLayoutEffect(() => {
    if (previous.current !== phase && phase !== 'posting') heading.current?.focus()
    previous.current = phase
  }, [phase])
  const allowed = workspace?.permissions?.[permission] !== false
  function dismiss() {
    if (phase === 'posting' || reading) return
    if (phase === 'unknown' && !window.confirm('Confirmarea lipsește. Închiderea poate lăsa o înregistrare neconfirmată. Închizi dialogul?')) return
    close()
  }
  return <Dialog close={dismiss}>
    <h2 id="dialog-title" ref={heading} tabIndex={-1}>{title}</h2>
    {!workspace && (error ? <><p className="error" role="alert">{error}</p>
      <button className="dv-secondary" disabled={reading} onClick={state.reread}>Reîncearcă citirea</button></>
      : <p role="status">Se încarcă loturile…</p>)}
    {workspace && !allowed && <p role="alert" className="error">Nu ai permisiunea necesară pentru această operațiune.</p>}
    {workspace && allowed && <div hidden={phase !== 'edit'}>{children}</div>}
    {workspace && allowed && entry && (phase === 'review' || phase === 'posting' || phase === 'unknown') && <>
      <p>Verifică diferențele. Înregistrarea modifică stocul numai după confirmare.</p>
      <Review entry={entry} data={workspace} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dv-tools">
        {phase === 'review' && <button className="dv-secondary" onClick={state.back}>Înapoi la editare</button>}
        <button className="primary" disabled={phase === 'posting'} onClick={state.confirm}>
          {phase === 'posting' ? 'Se înregistrează…' : phase === 'unknown' ? 'Reîncearcă aceeași cerere' : 'Confirmă înregistrarea'}
        </button>
      </div>
    </>}
    {phase === 'conflict' && <>
      <p className="error" role="alert">{error}</p>
      <button className="primary" disabled={reading} onClick={state.reread}>
        {reading ? 'Se recitește…' : 'Recitește stocul și mișcările'}
      </button>
    </>}
    {workspace && phase === 'changed' && <Changes state={state} data={workspace} />}
    {phase === 'denied' && <><p className="error" role="alert">{error}</p>
      <button className="dv-secondary" onClick={dismiss}>Închide</button></>}
    {error && workspace && phase === 'changed' && <p className="error" role="alert">{error}</p>}
  </Dialog>
}
