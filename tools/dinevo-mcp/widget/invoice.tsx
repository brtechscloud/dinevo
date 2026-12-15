import { useRef, useState } from 'react'
import { Check, CircleAlert, CircleCheck, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { decimal, qty, type Ingredient, type Invoice as Receipt } from '../../../src/features/inventory/model'
import type { SourceInvoice } from '../../../src/features/inventory/invoices/parser'
import './invoice.css'

type Item = Pick<Ingredient, 'id' | 'name' | 'unit'>
type Line = {
  source: SourceInvoice['lines'][number]
  ingredient?: string
  ingredient_id?: string
  unit: Item['unit'] | ''
  quantity: number | string
  price: string
  unit_bani?: number
  net_bani?: number
}
type Draft = Omit<Receipt, 'lines'> & {
  lines: Line[]
  declared_net_lei?: number
  total_net_bani?: number
  warnings: string[]
  clarifications: string[]
  ingredients?: Item[]
}
type Result = {
  receipt: Receipt & { total_net_bani?: number }
  stock?: { ingredient?: string, unit: string, stock?: number }[]
  warning?: string
}
type Props = {
  data: {
    location: { name: string, slug: string, organization?: string }
    status: 'review' | 'clarify' | 'saved' | 'cancelled' | 'error'
    preview?: Draft | Result
    result?: Result
    ingredients?: Item[]
    proposal?: number
    message?: string
  }
  call: (name: string, args: Record<string, unknown>) => Promise<void>
}

const currency = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const lei = (bani?: number) => bani == null ? '—' : currency.format(bani / 100) + ' lei'
const text = (value: string | number) => String(value).replace('.', ',')
const price = (line: Line) => line.price ?? (line.unit_bani != null ? text(line.unit_bani / 100) : '')

export function Invoice({ data, call }: Props) {
  const { location, status, preview, result, proposal } = data
  const draft = preview && 'lines' in preview ? preview : undefined
  const duplicate = preview && 'receipt' in preview ? preview : undefined
  const saved = duplicate ?? (status === 'saved' ? result : undefined)
  const canEdit = draft && !saved && (status === 'review' || status === 'clarify')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const edit = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const document = saved?.receipt ?? draft

  async function send(name: string, args: Record<string, unknown>) {
    if (busy) return
    setBusy(true)
    try {
      await call(name, args)
      setEditing(false)
      title.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  return <section className="invoice" aria-busy={busy}>
    <div className="inv-location"><MapPin aria-hidden size={16} />
      <span>{location.name}{location.organization && location.organization !== location.name && ' · ' + location.organization}</span>
    </div>
    <div className="inv-space">
      <h2 ref={title} tabIndex={-1}>{document?.number ? 'Factura ' + document.number : 'Recepție factură'}</h2>
      {canEdit && !editing && <button className="inv-edit" ref={edit} disabled={busy} onClick={() => setEditing(true)}>
        <Pencil aria-hidden size={15} /> Corectează
      </button>}
    </div>
    {!editing && document && <p>{document.supplier || 'Furnizor necunoscut'}
      {document.issued_on && ' · ' + document.issued_on.split('-').reverse().join('.')}</p>}
    {data.message && (status === 'error' || status === 'cancelled') &&
      <p role={status === 'error' ? 'alert' : 'status'}>{data.message}</p>}
    {status === 'cancelled' && !data.message && <p role="status">Ai renunțat la recepție. Stocul a rămas neschimbat.</p>}
    {saved && <>
      <strong className="inv-success" role="status"><CircleCheck aria-hidden size={20} />
        {duplicate ? 'Factură deja recepționată. Stocul a rămas neschimbat.'
          : 'Recepție salvată' + (saved.receipt.total_net_bani != null ? ' · ' + lei(saved.receipt.total_net_bani) : '')}</strong>
      {saved.warning && <p role="status">{saved.warning}</p>}
      {saved.stock && <section aria-label="Stoc actual">
        <h3>Stoc actual</h3>
        {saved.stock.map((row, i) => <div key={i} className="inv-space inv-stock">
          <span>{row.ingredient ?? 'Ingredient'}</span><strong>{row.stock == null ? '—' : qty(row.stock) + ' ' + row.unit}</strong>
        </div>)}
      </section>}
    </>}
    {canEdit && draft && <>
      {!!draft.clarifications.length && <div className="inv-alert" role="status">
        <strong><CircleAlert aria-hidden size={17} /> De verificat</strong>
        {draft.clarifications.map((message, i) => <p key={i}>{message}</p>)}
      </div>}
      {editing ? <Editor draft={draft} items={data.ingredients ?? draft.ingredients ?? []} busy={busy}
        back={() => { setEditing(false); requestAnimationFrame(() => edit.current?.focus()) }}
        review={source => send('receive_invoice', { slug: location.slug, source })} />
        : <>
          <ul className="inv-list" aria-label="Ingrediente și costuri fără TVA">
            {draft.lines.map((line, i) => <li key={i}>
              <div><strong>{line.ingredient || line.source.name || 'Linia ' + (i + 1)}</strong>
                {!line.ingredient ? <small className="inv-missing">Alege ingredientul</small> : line.ingredient !== line.source.name &&
                  <small>În factură · {line.source.name}</small>}
              </div>
              <span>{text(line.quantity || '—')} {line.unit} × {price(line) || '—'} lei</span>
              <strong>{lei(line.net_bani)}</strong>
            </li>)}
          </ul>
          {!!draft.warnings.length && <div role="status">{draft.warnings.map((w, i) => <p key={i}>{w}</p>)}</div>}
          {draft.declared_net_lei != null && <p>Total declarat · {currency.format(draft.declared_net_lei)} lei</p>}
          <div className="inv-space inv-total">Total fără TVA <strong>{lei(draft.total_net_bani)}</strong></div>
          {status === 'review' && proposal != null && <div className="inv-actions">
            <small>Confirmă în maximum 5 minute.</small>
            <button disabled={busy} onClick={() => send('confirm_action', { proposal, accept: false })}>Renunță</button>
            <button className="inv-primary" disabled={busy} onClick={() => send('confirm_action', { proposal, accept: true })}>
              <Check aria-hidden size={18} />Confirmă recepția
            </button>
          </div>}
        </>}
    </>}
  </section>
}

type Edit = { index: number, name: string, id: string, unit: Line['unit'], count: string, cost: string }

function corrected(row: Edit, previous?: Line) {
  const quantity = decimal(row.count)
  if (!quantity) throw new Error('Introdu o cantitate mai mare decât zero.')
  const basic = { ingredient_id: row.id, name: row.name.trim(), unit: row.unit, quantity }
  // Keep discounts and sub-ban prices when only the mapping or header changed.
  if (previous && previous.unit === row.unit && row.count === text(previous.quantity) && row.cost === price(previous)) {
    const source = previous.source
    if (source.net) return { ...basic, net: Number(source.net.replace(',', '.')) }
    if (source.price && !source.base && !source.baseUnit && source.unit.length <= 20) {
      return { ...basic, unit: source.unit, quantity: Number(source.quantity.replace(',', '.')),
        price: Number(source.price.replace(',', '.')) }
    }
  }
  return { ...basic, price: decimal(row.cost, true) / 100 }
}

function Editor({ draft, items, busy, back, review }: {
  draft: Draft, items: Item[], busy: boolean, back: () => void, review: (source: unknown) => Promise<void>
}) {
  const [error, setError] = useState('')
  const [rows, setRows] = useState<Edit[]>(() => draft.lines.map((line, index) => ({
    index, name: line.source.name, id: line.ingredient_id ?? '', unit: line.unit, count: text(line.quantity), cost: price(line),
  })))
  const next = useRef(rows.length)
  function change(row: Edit, patch: Partial<Edit>) {
    if (patch.unit !== undefined && patch.unit !== row.unit) patch = { ...patch, count: '', cost: '' }
    setRows(rows.map(r => row === r ? { ...r, ...patch } : r))
    setError('')
  }

  // MCP Apps can run in a sandbox without allow-forms. Trigger the tool
  // directly from the button after native validation, without navigation.
  function submit(form: HTMLFormElement) {
    if (!form.reportValidity()) return
    const fields = new FormData(form)
    const total = fields.get('total')
    try {
      const lines = rows.map(row => corrected(row, draft.lines[row.index]))
      const source = { supplier: fields.get('supplier'), number: fields.get('number'), issued_on: fields.get('date'),
        currency: 'RON', uncertainties: [], lines,
        ...(total && { total_net_lei: Number(String(total).replace(',', '.')) }) }
      void review(source)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Verifică valorile introduse.')
    }
  }

  return <form onSubmit={event => event.preventDefault()}>
    <fieldset disabled={busy}>
      <div className="inv-fields">
        <label>Furnizor<input required autoFocus name="supplier" defaultValue={draft.supplier} maxLength={100} /></label>
        <label>Număr factură<input required name="number" defaultValue={draft.number} maxLength={60} /></label>
        <label>Data emiterii<input required name="date" type="date" defaultValue={draft.issued_on} /></label>
        {draft.declared_net_lei != null && <label>Total declarat fără TVA (lei)
          <input required name="total" defaultValue={text(draft.declared_net_lei)} inputMode="decimal" pattern="[0-9]+([.,][0-9]+)?" />
        </label>}
      </div>
      {rows.map((row, i) => {
        const original = draft.lines[row.index]?.source
        return <section className="inv-row" key={row.index}>
          <div className="inv-space">
            <strong>Linia {i + 1}{original?.name && ' · ' + original.name}</strong>
            {rows.length > 1 && <button type="button" aria-label={'Elimină linia ' + (i + 1)}
              onClick={() => setRows(rows.filter(r => r !== row))}><Trash2 aria-hidden size={17} /></button>}
          </div>
          {original && <p>În factură · {original.quantity} {original.unit}
            {original.net ? ' · total net ' + original.net + ' lei' : original.price && ' · preț ' + original.price + ' lei'}</p>}
          <div className="inv-fields">
            <label>Denumire în factură<input required maxLength={200} value={row.name} onChange={e => change(row, { name: e.target.value })} /></label>
            <label>Ingredient<select required value={row.id} onChange={e => {
              const id = e.target.value
              change(row, { id, unit: items.find(item => item.id === id)?.unit ?? row.unit })
            }}>
              <option value="">Alege ingredientul</option>
              {items.map(item => <option key={item.id} value={item.id}>{item.name} · {item.unit}</option>)}
            </select></label>
          </div>
          <div className="inv-numbers">
            <label>Unitate<select required value={row.unit} onChange={e => change(row, { id: '', unit: e.target.value as Edit['unit'] })}>
              {!row.unit && <option value="">—</option>}
              <option>kg</option><option>l</option><option>buc</option>
            </select></label>
            <label>Cantitate<input required inputMode="decimal" value={row.count} onChange={e => change(row, { count: e.target.value })} /></label>
            <label>Lei/{row.unit || 'unitate'}<input required inputMode="decimal" value={row.cost} onChange={e => change(row, { cost: e.target.value })} /></label>
          </div>
        </section>
      })}
      {rows.length < 100 && <button type="button" onClick={() => setRows([...rows, {
        index: next.current++, id: '', name: '', unit: '', cost: '', count: '',
      }])}><Plus aria-hidden size={16} />Adaugă linie</button>}
      {!items.length && <p role="alert">Adaugă ingredientele în gestiunea locației, apoi verifică din nou factura.</p>}
      {!!draft.clarifications.length && <label className="inv-check">
        <input required type="checkbox" />Am verificat toate neclaritățile cu factura originală.
      </label>}
      {error && <p role="alert">{error}</p>}
      <div className="inv-actions">
        <button type="button" onClick={back}>Înapoi</button>
        <button type="button" className="inv-primary" disabled={!items.length}
          onClick={e => submit(e.currentTarget.form!)}>Verifică din nou</button>
      </div>
    </fieldset>
  </form>
}
