import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Dialog } from '../../../shared/ui/Dialog'
import { decimal, money, qty, totalCost, type Ingredient, type IngredientIndex, type Line } from '../model'
import { useRequestId } from '../useRequestId'
import { receiveDelivery } from './api'
import { PlacementFields, StoreNotice, useReceivingStores } from './PlacementFields'
import type { Arrival, DeliveriesProps, Delivery, DeliveryLine } from './types'

type Props = Pick<DeliveriesProps, 'slug' | 'ingredients' | 'onCreate' | 'canViewCosts' | 'owner' | 'onSaved'> & {
  delivery: Delivery
  close: () => void
}

type Row = { source: DeliveryLine, amount: string, ingredientId: string, storeId: string, lot: string, expires: string }

export function remaining(line: DeliveryLine) {
  return Math.max(0, (Math.round(line.quantity * 1000) - Math.round(line.received * 1000)
    - Math.round((line.closed ?? 0) * 1000)) / 1000)
}

export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

const normalize = (text: string) => text.trim().toLocaleLowerCase('ro').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/\s+/g, ' ')

function prepare(delivery: Delivery, ingredients: IngredientIndex): Row[] {
  const local = [...ingredients.values()]
  return delivery.lines.filter(line => remaining(line) > 0).map(source => {
    const matches = local.filter(i => i.unit === source.unit && normalize(i.name) === normalize(source.name))
    return { source, amount: qty(remaining(source)), ingredientId: matches.length === 1 ? matches[0].id : '', storeId: '', lot: '', expires: '' }
  })
}

function review(rows: Row[], ingredients: IngredientIndex, receivedOn: string, costs: boolean) {
  const lines: Arrival[] = []
  const prices: Line[] = []
  if (!receivedOn) return { issue: 'Alege data recepției.' }
  for (const { source, amount, ingredientId, storeId, lot, expires } of rows) {
    let quantity: number
    try { quantity = decimal(amount.trim() || '0') }
    catch { return { issue: source.name + ' · Introdu o cantitate cu maximum trei zecimale.' } }
    if (!quantity) continue
    if (quantity > remaining(source)) return { issue: source.name + ' · Cantitatea depășește restul de primit.' }
    if (ingredients.get(ingredientId)?.unit !== source.unit) return { issue: source.name + ' · Alege ingredientul local.' }
    lines.push({ line: source.line, ingredient_id: ingredientId, quantity, ...(storeId ? { store_id: storeId } : {}), ...(lot.trim() ? { lot: lot.trim() } : {}),
      ...(expires ? { expires_on: expires } : {}) })
    if (costs && typeof source.unit_bani === 'number') prices.push({ ingredient_id: ingredientId, quantity, unit_bani: source.unit_bani })
  }
  if (!lines.length) return { issue: 'Introdu cel puțin o cantitate primită.' }
  return { lines, total: prices.length === lines.length ? totalCost(prices, ingredients) : null }
}

function IngredientCreator({ source, create }: {
  source: DeliveryLine
  create: (name: string) => Promise<void>
}) {
  const [name, setName] = useState(source.name.slice(0, 80))
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    setError('')
    try { await create(name.trim()) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Verifică ingredientele din gestiune.') }
  }
  if (!open) return <button type="button" className="text-button" onClick={() => setOpen(true)}>
    <Plus aria-hidden /> Ingredient nou
  </button>
  return <div className="delivery-create">
    <label>Nume ingredient ({source.unit})<input autoFocus value={name} onChange={event => setName(event.target.value)} maxLength={80} /></label>
    <small>Ingredientul rămâne în gestiune și dacă anulezi recepția.</small>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="dv-tools">
      <button type="button" className="dv-secondary" disabled={!name.trim()} onClick={save}>Creează cu stoc zero</button>
      <button type="button" className="text-button" onClick={() => setOpen(false)}>Renunță</button>
    </div>
  </div>
}

export function DeliveryDialog({ slug, delivery, ingredients, onCreate, canViewCosts, owner, onSaved, close }: Props) {
  const placement = useReceivingStores(slug)
  const [original, setOriginal] = useState(delivery)
  const [rows, setRows] = useState(() => prepare(delivery, ingredients))
  const [added, setAdded] = useState<Ingredient[]>([])
  const [receivedOn, setReceivedOn] = useState(today)
  const [busy, setBusy] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRequestId()
  const local = new Map(ingredients)
  for (const item of added) if (!local.has(item.id)) local.set(item.id, item)
  const complete = delivery.lines.every(line => remaining(line) === 0)
  const changed = JSON.stringify(original.lines) !== JSON.stringify(delivery.lines)
  const preview = review(rows, local, receivedOn, canViewCosts)

  function edit(next: Row[]) { setRows(next); setConfirmed(false); setError('') }
  function update(row: Row, fields: Partial<Omit<Row, 'source'>>) {
    edit(rows.map(item => item === row ? { ...item, ...fields } : item))
  }
  async function create(row: Row, name: string) {
    setBusy(true)
    try {
      const item = await onCreate(name, row.source.unit)
      setAdded(current => [...current, item])
      update(row, { ingredientId: item.id })
    } finally { setBusy(false) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || placement.loading || !confirmed || changed || complete || !preview.lines) return
    setBusy(true); setError('')
    try {
      const id = requestId([delivery.id, original.lines, preview.lines, receivedOn])
      await receiveDelivery(slug, delivery.id, preview.lines, receivedOn, id)
      onSaved('Recepția a fost înregistrată. Poți deschide și tipări nota de recepție.')
      close()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am primit confirmarea. Verifică recepțiile.')
      setBusy(false)
    }
  }

  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title">Recepție · {delivery.venue}</h2>
    <p>{delivery.supplier} · Factura {delivery.number}</p>
    {complete || changed ? <div className="delivery-changed">
      <p role="status">{complete ? 'Nu mai sunt cantități de primit.' : 'Cantitățile s-au schimbat între timp.'}</p>
      <button type="button" className="dv-secondary" onClick={() => {
        if (complete) return close()
        setOriginal(delivery); edit(prepare(delivery, local))
      }}>{complete ? 'Închide' : 'Reîncarcă restul de primit'}</button>
    </div> : <form className="edit-form delivery-form" onSubmit={submit}>
      <fieldset className="inv-fields" disabled={busy}>
        <small>Introdu cantitățile primite acum. Lasă gol pentru marfa care va sosi ulterior.</small>
        <label>Data recepției<input type="date" required value={receivedOn} onChange={e => { setReceivedOn(e.target.value); setConfirmed(false) }} /></label>
        <div className="dv-tools">
          <button type="button" className="dv-secondary" onClick={() => edit(rows.map(row => ({ ...row, amount: qty(remaining(row.source)) })))}>Completează tot restul</button>
          <button type="button" className="text-button" onClick={() => edit(rows.map(row => ({ ...row, amount: '' })))}>Golește cantitățile</button>
        </div>
        <StoreNotice {...placement} />
        {rows.map(row => {
          const { source, ingredientId, amount } = row
          const { name, unit, unit_bani, line, received } = source
          return <section className="delivery-item" key={line} aria-label={name}>
            <div className="inv-row"><strong>{name}</strong>{canViewCosts && typeof unit_bani === 'number' && <small>{money(unit_bani)}/{unit}</small>}</div>
            <small>Primit anterior · {qty(received)} {unit} · Rămas · {qty(remaining(source))} {unit}</small>
            <div className="delivery-fields">
              <label>Ingredient local<select value={ingredientId} onChange={e => update(row, { ingredientId: e.target.value })}>
                <option value="">Alege ingredientul</option>
                {[...local.values()].filter(i => i.unit === unit).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select></label>
              <label>Primit acum ({unit})<input inputMode="decimal" placeholder="0" value={amount} onFocus={e => e.currentTarget.select()}
                onChange={e => update(row, { amount: e.target.value })} /></label>
              <PlacementFields storeId={row.storeId} lot={row.lot} expires={row.expires}
                referenceDate={receivedOn} stores={placement.stores} change={patch => update(row, patch)} />
            </div>
            {owner && !ingredientId && <IngredientCreator source={source} create={name => create(row, name)} />}
          </section>
        })}
        {preview.lines ? <>
          {canViewCosts && preview.total != null && <div className="inv-row delivery-total"><span>Valoare primită fără TVA</span><strong>{money(preview.total)}</strong></div>}
          <label className="stock"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
            Confirm cantitățile și ingredientele pentru {delivery.venue}.</label>
        </> : <p className="error" role="status">{preview.issue}</p>}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy || placement.loading || !confirmed || !preview.lines}>{busy ? 'Se salvează…' : 'Confirmă recepția'}</button>
    </form>}
  </Dialog>
}
