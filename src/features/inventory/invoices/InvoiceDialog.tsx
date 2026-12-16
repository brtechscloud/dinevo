import { useState, type FormEvent } from 'react'
import { Dialog } from '../../../shared/ui/Dialog'
import { receiveInvoice } from '../api'
import { Allocation } from '../company/Allocation'
import { StoreNotice, useReceivingStores } from '../company/PlacementFields'
import { today } from '../company/DeliveryDialog'
import { allocate, prepareBill } from '../company/api'
import type { Buyer, Delivery, SplitLine } from '../company/types'
import { money, totalCost, type Ingredient, type IngredientIndex } from '../model'
import { useRequestId } from '../useRequestId'
import { csvHeader } from './csv'
import { LineEditor } from './LineEditor'
import { readInvoice, reviewInvoice, type Draft } from './parser'
import type { SpvSource } from '../spv/types'
import './invoices.css'

export type ReceiptActions = {
  slug: string
  ingredients: IngredientIndex
  createIngredient: (name: string, unit: Ingredient['unit']) => Promise<Ingredient>
  saved: (message: string) => void
}

type Props = ReceiptActions & {
  close: () => void
  venue?: string
  company?: Buyer
  allocated: (id: string, local: boolean) => void
  incoming?: { draft: Draft, source: SpvSource }
  deliveries?: Delivery[]
  openExisting: (billId: string) => void
}

const template = 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + csvHeader + '\r\n')

function initialRows(slug: string, draft?: Draft): SplitLine[] {
  return draft?.lines.map(({ index, source, unit, quantity, price }) => ({
    index, name: source.name, unit, quantity, price, shares: { [slug]: quantity },
  })) ?? []
}

function review(draft: Draft, rows: SplitLine[], props: Props) {
  try {
    if (props.company) return { bill: prepareBill(props.slug, props.company, draft, rows, props.incoming?.source) }
    if (props.incoming) throw new Error('Locația nu mai este asociată firmei.')
    return { invoice: reviewInvoice(draft, props.ingredients) }
  } catch (reason) {
    return { problem: reason instanceof Error ? reason.message : 'Verifică datele facturii.' }
  }
}

export function InvoiceDialog(props: Props) {
  const { slug, ingredients, close, saved, createIngredient, venue, company, incoming, allocated } = props
  const placement = useReceivingStores(slug, !company)
  const expectedCif = company?.cif
  const preview = incoming?.source.environment === 'test'
  const [rows, setRows] = useState(() => initialRows(slug, incoming?.draft))
  const [draft, setDraft] = useState<Draft | undefined>(incoming?.draft)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const requestId = useRequestId()
  const result = draft && !preview ? review(draft, rows, props) : undefined
  const invoice = result?.invoice
  const bill = result?.bill
  const local = bill?.allocations.some(destination => destination.slug === slug) ?? false
  const normalize = (text: string) => text.trim().toLocaleLowerCase('ro').replace(/\s+/g, ' ')
  const matches = draft ? [...new Set((props.deliveries ?? []).filter(item =>
    normalize(item.number) === normalize(draft.number) && (normalize(item.supplier) === normalize(draft.supplier)
      || (!!draft.supplierCif && draft.supplierCif === item.supplier_cif))
  ).map(item => item.bill_id))] : []

  async function create(name: string, unit: Ingredient['unit']) {
    setBusy(true)
    try {
      return await createIngredient(name, unit)
    } finally {
      setBusy(false)
    }
  }

  function edit(value?: Draft) {
    setError('')
    setConfirmed(false)
    setDraft(value)
  }

  async function load(file: File) {
    setBusy(true)
    setError('')
    try {
      const input = await readInvoice(file, ingredients, /\.csv$/i.test(file.name) ? undefined : expectedCif)
      setRows(initialRows(slug, input))
      edit(input)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Verifică fișierul ales.')
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || placement.loading || preview || !confirmed || (!invoice && !bill)) return
    setBusy(true)
    setError('')
    try {
      if (bill) {
        allocated(await allocate(bill, requestId(bill)), local)
      } else if (invoice) {
        await receiveInvoice(slug, invoice, requestId(invoice))
        saved('Factura ' + invoice.number + ' a fost recepționată. Stocul și costurile au fost actualizate.')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am primit confirmarea recepției.')
      setBusy(false)
    }
  }

  const heading = preview ? 'Previzualizare SPV' : company ? 'Repartizează factura' : 'Verifică recepția'
  const submitLabel = company ? (local ? 'Continuă la recepție' : 'Salvează repartizarea') : 'Confirmă recepția'
  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title">{draft ? heading : 'Încarcă factura'}</h2>
    {!draft ? <div className="inv-fields inv-file">
      <label>Factură în lei
        <input type="file" accept=".csv,.xml,.zip" disabled={busy} onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void load(file)
        }} />
      </label>
      <p>Arhivă ZIP din SPV de cel mult 10 MB sau fișier XML UBL ori CSV de cel mult 2 MB. O factură, maximum 100 de linii.</p>
      {expectedCif && <small>Beneficiarul din XML trebuie să aibă CIF {expectedCif}.</small>}
      <a href={template} download="model-factura.csv">Descarcă modelul CSV</a>
      <small>O linie pentru fiecare ingredient. Folosește data AAAA-LL-ZZ, unitatea kg, l sau buc și prețul unitar în lei fără TVA.</small>
      {busy && <p role="status">Se citește factura…</p>}
      {error && <p role="alert" className="error">{error}</p>}
    </div> : <form onSubmit={submit} className="edit-form inv-invoice">
      {matches.length === 1 && <div role="status" className="delivery-changed">
        <p>Există deja o factură cu acest furnizor și număr.</p>
        <button type="button" className="dv-secondary" onClick={() => props.openExisting(matches[0])}>Vezi factura existentă</button>
      </div>}
      <fieldset disabled={busy || preview} className="inv-fields">
        <div>
          {company ? <strong>{company.name} · CIF {company.cif}</strong> : venue && <strong>Recepție la {venue}</strong>}
          {incoming && <small>Mesaj SPV {incoming.source.messageId} · {incoming.source.environment === 'prod' ? 'Producție' : 'Test'}</small>}
          {!company && draft.buyerCif && <small>CIF cumpărător {draft.buyerCif}</small>}
          {draft.supplierCif && <small>CIF furnizor {draft.supplierCif}</small>}
        </div>
        <div className="inv-row">
          <label>Furnizor<input required readOnly={!!incoming} maxLength={100} value={draft.supplier}
            onChange={e => edit({ ...draft, supplier: e.target.value })} /></label>
          <label>Număr factură<input required readOnly={!!incoming} maxLength={60} value={draft.number}
            onChange={e => edit({ ...draft, number: e.target.value })} /></label>
          <label>Data emiterii<input required readOnly={!!incoming} type="date" value={draft.issued_on}
            onChange={e => edit({ ...draft, issued_on: e.target.value })} /></label>
        </div>
        <div className="inv-row">
          <h3>Ingrediente · {company ? rows.length : draft.lines.length}</h3>
          {!incoming && <button type="button" className="text-button" onClick={() => edit()}>Alt fișier</button>}
        </div>
        {company ? <>
          <small>{preview ? 'Facturile din mediul de test nu modifică stocurile.' :
            'Păstrează articolele de stoc. Fiecare locație va confirma separat cantitățile primite.'}</small>
          <Allocation company={company} slug={slug} lines={rows} change={lines => {
            setRows(lines)
            edit(draft)
          }} />
        </> : <>
          <small>Verifică asocierile și elimină liniile care nu intră în stoc. Transformăm g în kg și ml în l. Prețurile nete se rotunjesc la bani.</small>
          <StoreNotice {...placement} />
          {draft.lines.map(line => <LineEditor key={line.index} line={line} ingredients={ingredients} create={create} stores={placement.stores} receivedOn={today()}
            change={value => edit({ ...draft, lines: draft.lines.map(row => row === line ? value : row) })}
            remove={() => edit({ ...draft, lines: draft.lines.filter(row => row !== line) })} />)}
        </>}
        {invoice &&
          <div className="inv-row inv-invoice-total">
            <span>Valoare stoc fără TVA</span><strong>{money(totalCost(invoice.lines, ingredients))}</strong>
          </div>
        }
        {(invoice || bill) ? <label className="stock"><input type="checkbox" required checked={confirmed}
            onChange={e => setConfirmed(e.target.checked)} />
            {bill ? 'Confirm repartizarea pe locații și costurile unitare.' : 'Confirm cantitățile primite și costurile unitare.'}
          </label> : result?.problem && <p className="error" role="status">{result.problem}</p>}
      </fieldset>
      {error && <p role="alert" className="error">{error}</p>}
      {preview ? <button className="dv-secondary" type="button" onClick={close}>Închide</button> :
        <button className="primary" disabled={(!invoice && !bill) || !confirmed || busy || placement.loading || matches.length === 1}>
          {busy ? 'Se înregistrează…' : submitLabel}
        </button>}
    </form>}
  </Dialog>
}
