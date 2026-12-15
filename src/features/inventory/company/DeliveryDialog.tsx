import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Dialog } from '../../../shared/ui/Dialog'
import { decimal, money, qty, totalCost, type Ingredient, type IngredientIndex, type Line } from '../model'
import { useRequestId } from '../useRequestId'
import type { Arrival, DeliveriesProps, Delivery, DeliveryLine } from './types'

type Props = Pick<DeliveriesProps, 'ingredients' | 'onConfirm' | 'onCreate'> & {
  delivery: Delivery
  close: () => void
}

type Row = { source: DeliveryLine, amount: string, ingredientId: string }

export function remaining(line: DeliveryLine) {
  return (Math.round(line.quantity * 1000) - Math.round(line.received * 1000)) / 1000
}

const normalize = (text: string) => text.trim().toLocaleLowerCase('ro').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/\s+/g, ' ')

function prepare(delivery: Delivery, ingredients: IngredientIndex): Row[] {
  const local = [...ingredients.values()]
  return delivery.lines.filter(line => remaining(line) > 0).map(source => {
    const name = normalize(source.name)
    const matches = local.filter(i => i.unit === source.unit && normalize(i.name) === name)
    return { source, amount: qty(remaining(source)), ingredientId: matches.length === 1 ? matches[0].id : '' }
  })
}

function review(rows: Row[], ingredients: IngredientIndex) {
  const lines: Arrival[] = []
  const costs: Line[] = []
  for (const { source, amount, ingredientId } of rows) {
    let quantity: number
    try {
      quantity = decimal(amount.trim() || '0')
    } catch {
      return { issue: source.name + ' · Scrie o cantitate pozitivă cu cel mult trei zecimale sau lasă câmpul gol.' }
    }
    if (!quantity) continue
    if (quantity > remaining(source)) return { issue: source.name + ' · Cantitatea depășește restul de primit.' }
    if (ingredients.get(ingredientId)?.unit !== source.unit) return { issue: source.name + ' · Alege ingredientul local.' }
    lines.push({ line: source.line, ingredient_id: ingredientId, quantity })
    costs.push({ ingredient_id: ingredientId, quantity, unit_bani: source.unit_bani })
  }
  if (!lines.length) return { issue: 'Introdu cel puțin o cantitate primită.' }
  return { lines, total: totalCost(costs, ingredients) }
}

function IngredientCreator({ source, create }: {
  source: DeliveryLine
  create: (name: string) => Promise<void>
}) {
  const [name, setName] = useState(source.name)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    setError('')
    try {
      await create(name.trim())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Verifică ingredientele din gestiune.')
    }
  }

  if (!open) return <button type="button" className="text-button" onClick={() => setOpen(true)}>
    <Plus aria-hidden /> Ingredient nou
  </button>
  return <div className="delivery-create">
    <label>Nume ingredient ({source.unit})
      <input autoFocus value={name} onChange={event => setName(event.target.value)} maxLength={80} />
    </label>
    <small>{name.trim().length > 80 ? 'Scurtează numele la cel mult 80 de caractere.' :
      'Ingredientul rămâne în gestiune și dacă anulezi recepția.'}</small>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="dv-tools">
      <button type="button" className="dv-secondary" disabled={!name.trim() || name.trim().length > 80}
        onClick={save}>Creează cu stoc zero</button>
      <button type="button" className="text-button" onClick={() => setOpen(false)}>Renunță</button>
    </div>
  </div>
}

export function DeliveryDialog({ delivery, ingredients, onCreate, onConfirm, close }: Props) {
  const [original, setOriginal] = useState(delivery)
  const [rows, setRows] = useState(() => prepare(delivery, ingredients))
  const [added, setAdded] = useState<Ingredient[]>([])
  const [busy, setBusy] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRequestId()

  // Ingredient creation can be acknowledged before the next inventory read.
  const local = new Map(ingredients)
  for (const item of added) if (!local.has(item.id)) local.set(item.id, item)
  const complete = delivery.lines.every(line => remaining(line) === 0)
  const changed = original.lines.some((line, i) => line.received !== delivery.lines[i]?.received)
  const preview = review(rows, local)

  function edit(next: Row[]) {
    setRows(next)
    setConfirmed(false)
    setError('')
  }

  function update(row: Row, fields: Partial<Pick<Row, 'amount' | 'ingredientId'>>) {
    edit(rows.map(item => item === row ? { ...item, ...fields } : item))
  }

  async function create(row: Row, name: string) {
    setBusy(true)
    try {
      const item = await onCreate(name, row.source.unit)
      setAdded(current => [...current, item])
      update(row, { ingredientId: item.id })
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !confirmed || changed || complete || !preview.lines) return
    setBusy(true)
    setError('')
    try {
      // The next partial intake may contain the same quantities as this one.
      const id = requestId([delivery.id, original.lines.map(line => line.received), preview.lines])
      await onConfirm(delivery.id, preview.lines, id)
      close()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am primit confirmarea. Verifică recepțiile acestei facturi.')
      setBusy(false)
    }
  }

  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title">Recepție · {delivery.venue}</h2>
    <p>{delivery.supplier} · Factura {delivery.number}</p>
    {complete || changed ? <div className="delivery-changed">
      <p role="status">{complete ? 'Marfa a fost recepționată integral.' : 'Cantitățile primite s-au schimbat între timp.'}</p>
      <button type="button" className="dv-secondary" disabled={busy} onClick={() => {
        if (complete) return close()
        setOriginal(delivery)
        edit(prepare(delivery, local))
      }}>{complete ? 'Închide' : 'Reîncarcă restul de primit'}</button>
    </div> : <form className="edit-form delivery-form" onSubmit={submit}>
      <fieldset className="inv-fields" disabled={busy}>
        <small>Modifică doar cantitățile primite acum. Lasă câmpul gol pentru marfa care va sosi ulterior.</small>
        <div className="dv-tools">
          <button type="button" className="dv-secondary" onClick={() =>
            edit(rows.map(row => ({ ...row, amount: qty(remaining(row.source)) })))}>Completează tot restul</button>
          <button type="button" className="text-button" onClick={() =>
            edit(rows.map(row => ({ ...row, amount: '' })))}>Golește cantitățile</button>
        </div>
        {rows.map(row => {
          const { source, ingredientId, amount } = row
          const { name, unit, unit_bani, line, received } = source
          return <section className="delivery-item" key={line} aria-label={name}>
            <div className="inv-row">
              <strong>{name}</strong>
              <small>{money(unit_bani)}/{unit}</small>
            </div>
            <small>Primit anterior · {qty(received)} {unit} · Rămas · {qty(remaining(source))} {unit}</small>
            <div className="delivery-fields">
              <label>Ingredient local
                <select value={ingredientId} onChange={event => update(row, { ingredientId: event.target.value })}>
                  <option value="">Alege ingredientul</option>
                  {[...local.values()].filter(i => i.unit === unit).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </label>
              <label>Primit acum ({unit})
                <input inputMode="decimal" placeholder="0" value={amount} onFocus={event => event.currentTarget.select()}
                  onChange={event => update(row, { amount: event.target.value })} />
              </label>
            </div>
            {!ingredientId && <IngredientCreator source={source} create={name => create(row, name)} />}
          </section>
        })}
        {preview.lines ? <>
          <div className="inv-row delivery-total"><span>Valoare primită fără TVA</span><strong>{money(preview.total)}</strong></div>
          <label className="stock"><input type="checkbox" required checked={confirmed}
            onChange={event => setConfirmed(event.target.checked)} />
            Confirm cantitățile primite și ingredientele alese pentru {delivery.venue}.</label>
        </> : <p className="error" role="status">{preview.issue}</p>}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy || !confirmed || !preview.lines}>
        {busy ? 'Se salvează…' : 'Confirmă recepția'}
      </button>
    </form>}
  </Dialog>
}
