import { useState, type FormEvent } from 'react'
import { Dialog } from '../../../shared/ui/Dialog'
import { decimal, money, qty, type IngredientIndex } from '../model'
import { useRequestId } from '../useRequestId'
import { closeDelivery, moveDelivery, recordStorno, resolveDelivery, returnReceipt } from './api'
import { remaining } from './DeliveryDialog'
import type { BillPart, BillReceipt, Branch, Delivery, ResolutionKind } from './types'

export type Action = 'resolve' | 'close' | 'move' | 'return' | 'storno'
type Props = {
  slug: string, delivery: Delivery, action: Action, receipt?: BillReceipt, locations: Branch[],
  ingredients: IngredientIndex, close: () => void, saved: (message: string) => void
}
type Available = BillPart & { name: string, unit: string, unit_bani?: number, stock?: number, lot?: string, expires_on?: string, store_name?: string }

const titles: Record<Action, string> = {
  resolve: 'Înregistrează o diferență', close: 'Închide restul de primit',
  move: 'Transferă restul către altă locație', return: 'Retur către furnizor', storno: 'Înregistrează storno'
}
const kinds: Record<ResolutionKind, string> = { missing: 'Lipsă', damaged: 'Deteriorat', refused: 'Refuzat' }
const messages: Record<Action, string> = {
  resolve: 'Diferența a fost înregistrată.', close: 'Restul a fost închis cu justificare.',
  move: 'Cantitățile au fost transferate.', return: 'Returul a fost înregistrat în stoc.',
  storno: 'Storno a fost înregistrat în evidența financiară.'
}

function available({ delivery, action, receipt }: Props): Available[] {
  if (action === 'return') return (receipt?.lines ?? []).map(line => ({
    ...line,
    quantity: Math.max(0, Math.round((line.quantity - (line.returned ?? 0)) * 1000) / 1000),
    name: delivery.lines.find(item => item.line === line.line)?.name ?? 'Articol'
  })).filter(line => line.quantity > 0)
  if (action === 'storno') return (delivery.bill_lines ?? []).map(line => ({
    ...line, quantity: Math.max(0, Math.round((line.quantity - (delivery.storno ?? [])
      .reduce((sum, record) => sum + (record.lines.find(item => item.line === line.line)?.quantity ?? 0), 0)) * 1000) / 1000)
  })).filter(line => line.quantity > 0)
  return delivery.lines.map(line => ({ ...line, quantity: remaining(line) })).filter(line => line.quantity > 0)
}

function selected(rows: Available[], values: Record<number, string>) {
  const lines: BillPart[] = []
  for (const row of rows) {
    let quantity: number
    try { quantity = decimal(values[row.line]?.trim() || '0') }
    catch { return { issue: row.name + ' · Verifică numărul de zecimale.' } }
    if (!quantity) continue
    if (row.stock != null && quantity > row.stock) return { issue: row.name + ' · Stoc disponibil pentru retur ' + qty(row.stock) + ' ' + row.unit + '.' }
    if (Math.round(quantity * 1000) > Math.round(row.quantity * 1000)) return { issue: row.name + ' · Cantitatea depășește restul disponibil.' }
    lines.push({ line: row.line, quantity })
  }
  return lines.length ? { lines } : { issue: 'Introdu cel puțin o cantitate.' }
}

function stornoTotal(rows: Available[], lines: BillPart[]) {
  let total = 0n
  for (const part of lines) {
    const price = rows.find(row => row.line === part.line)?.unit_bani
    if (price == null) return undefined
    total += BigInt(Math.round(part.quantity * 1000)) * BigInt(price)
  }
  return Number((total + 500n) / 1000n)
}

export function ActionDialog(props: Props) {
  const { slug, delivery, action, receipt, locations, close, saved } = props
  const rows = available(props)
  const [values, setValues] = useState<Record<number, string>>({})
  const [reason, setReason] = useState('')
  const [kind, setKind] = useState<ResolutionKind>('missing')
  const [destination, setDestination] = useState('')
  const [reference, setReference] = useState('')
  const [amount, setAmount] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [importNotice, setImportNotice] = useState('')
  const requestId = useRequestId()
  const selection = selected(rows, values)
  const total = selection.lines && action === 'storno' ? stornoTotal(rows, selection.lines) : undefined
  let enteredAmount: number | undefined
  try { if (amount.trim()) enteredAmount = decimal(amount, true) } catch { /* Invalid amount stays disabled. */ }
  const valid = action === 'close' ? !!reason.trim() : action === 'storno'
    ? !!selection.lines && !!reference.trim() && total !== undefined && enteredAmount === total
    : !!selection.lines && !!reason.trim() && (action !== 'move' || !!destination)
  function reset() { setConfirmed(false); setError('') }

  async function loadCredit(file: File) {
    setBusy(true); reset(); setImportNotice('')
    try {
      const { readCreditNote } = await import('../invoices/creditNote')
      const note = await readCreditNote(file)
      const normalize = (text: string) => text.trim().toLocaleLowerCase('ro').replace(/\s+/g, ' ')
      if (normalize(note.invoice) !== normalize(delivery.number)) throw new Error('Nota storno indică altă factură.')
      if (delivery.supplier_cif && note.supplierCif ? delivery.supplier_cif !== note.supplierCif
        : normalize(note.supplier) !== normalize(delivery.supplier)) throw new Error('Furnizorul notei storno diferă de cel al facturii.')
      const next: Record<number, string> = {}
      for (const part of note.lines) {
        const matches = rows.filter(row => normalize(row.name) === normalize(part.name) && row.unit === part.unit)
        if (matches.length !== 1 || Object.hasOwn(next, matches[0].line)) {
          throw new Error('Asociază manual liniile storno. Denumirile sau unitățile nu corespund univoc facturii.')
        }
        next[matches[0].line] = qty(part.quantity)
      }
      if (stornoTotal(rows, note.lines.map(part => ({ line: rows.find(row => normalize(row.name) === normalize(part.name) && row.unit === part.unit)!.line,
        quantity: part.quantity }))) !== note.amount) throw new Error('Valoarea storno nu corespunde costurilor facturii inițiale.')
      setValues(next); setReference(note.reference); setAmount((note.amount / 100).toFixed(2).replace('.', ','))
      setImportNotice('Nota storno a fost citită. Verifică liniile și valoarea înainte de confirmare.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nota storno nu a putut fi citită.')
    } finally { setBusy(false) }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || !confirmed || busy) return
    setBusy(true); setError('')
    const lines = selection.lines ?? []
    const key = requestId([action, delivery.id, receipt?.id, lines, reason.trim(), kind, destination, reference.trim(), enteredAmount])
    try {
      if (action === 'close') await closeDelivery(slug, delivery.id, reason.trim(), key)
      if (action === 'resolve') await resolveDelivery(slug, delivery.id, lines.map(line => ({ ...line, kind, reason: reason.trim() })), key)
      if (action === 'move') await moveDelivery(slug, delivery.id, destination, lines, reason.trim(), key)
      if (action === 'return' && receipt) await returnReceipt(slug, receipt.id, lines, reason.trim(), key)
      if (action === 'storno' && enteredAmount != null) await recordStorno(slug, delivery.bill_id, reference.trim(), enteredAmount, lines, key)
      saved(messages[action]); close()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Operațiunea nu a fost confirmată. Verifică istoricul înainte de a reîncerca.')
      setBusy(false)
    }
  }

  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title">{titles[action]}</h2>
    <p>{delivery.supplier} · Factura {delivery.number}{receipt && ' · NIR ' + receipt.number}</p>
    <form className="edit-form delivery-form" onSubmit={submit}>
      <fieldset className="inv-fields" disabled={busy}>
        {action === 'close' && <p>Se închide întregul rest de primit. Stocul rămâne neschimbat.</p>}
        {action === 'return' && <p>Returul scade doar din lotul recepționat pe această notă. Cantitatea trebuie să fie disponibilă în depozitele locației.</p>}
        {action === 'storno' && <p>Storno înregistrează corecția financiară. Stocul se corectează separat prin retur.</p>}
        {action === 'storno' && <label>Încarcă nota storno, opțional (XML sau ZIP)
          <input type="file" accept=".xml,.zip" onChange={e => {
            const file = e.target.files?.[0]; e.target.value = ''; if (file) void loadCredit(file)
          }} /></label>}
        {importNotice && <p role="status" className="inv-saved">{importNotice}</p>}
        {action === 'resolve' && <label>Tip diferență<select value={kind} onChange={e => { setKind(e.target.value as ResolutionKind); reset() }}>
          {Object.entries(kinds).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select></label>}
        {action === 'move' && <label>Locație destinatară<select required value={destination} onChange={e => { setDestination(e.target.value); reset() }}>
          <option value="">Alege locația</option>
          {locations.filter(place => place.slug !== slug).map(place => <option key={place.slug} value={place.slug}>{place.name}</option>)}
        </select></label>}
        {action === 'storno' && <label>Referința documentului storno<input required maxLength={100} value={reference}
          onChange={e => { setReference(e.target.value); reset() }} /></label>}
        {action !== 'close' && <>
          <div className="dv-tools"><button type="button" className="dv-secondary" onClick={() => {
            setValues(Object.fromEntries(rows.map(row => [row.line, qty(Math.max(0, Math.min(row.stock ?? row.quantity, row.quantity)))]))); reset()
          }}>Completează tot restul</button></div>
          {rows.map(row => <label key={row.line}>{row.name} · max. {qty(row.quantity)} {row.unit}
            {action === 'return' && <small>Lot · {row.lot || 'Fără cod declarat'}
              {row.expires_on && ' · Expirare ' + row.expires_on.split('-').reverse().join('.')}
              {row.store_name && ' · Depozit inițial ' + row.store_name}</small>}
            {row.stock != null && <small>Stoc local · {qty(row.stock)} {row.unit}</small>}
            <input inputMode="decimal" placeholder="0" value={values[row.line] ?? ''} onChange={e => {
              setValues(current => ({ ...current, [row.line]: e.target.value })); reset()
            }} />
          </label>)}
          {!rows.length && <p role="status">Nu există cantități disponibile.</p>}
        </>}
        {action === 'storno' ? <>
          {total != null && <p>Valoare calculată fără TVA · <strong>{money(total)}</strong></p>}
          <label>Valoare document fără TVA (lei)<input required inputMode="decimal" value={amount}
            onChange={e => { setAmount(e.target.value); reset() }} /></label>
        </> : <label>Motiv și justificare<textarea required maxLength={500} value={reason}
          onChange={e => { setReason(e.target.value); reset() }} /></label>}
        {action !== 'close' && !selection.lines && <p role="status" className="error">{selection.issue}</p>}
        <label className="stock"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
          Confirm operațiunea și datele introduse.</label>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={!valid || !confirmed || busy}>{busy ? 'Se salvează…' : 'Confirmă operațiunea'}</button>
    </form>
  </Dialog>
}
