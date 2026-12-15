import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Dialog } from '../../../shared/ui/Dialog'
import { receiveInvoice } from '../api'
import { money, totalCost, type Ingredient, type IngredientIndex, type InvoiceSource } from '../model'
import { useRequestId } from '../useRequestId'
import { csvHeader } from './csv'
import { LineEditor } from './LineEditor'
import { readInvoice, reviewInvoice, type Draft } from './parser'
import './invoices.css'

type Props = {
  slug: string
  venueLabel: string
  source: InvoiceSource
  ingredients: IngredientIndex
  createIngredient: (name: string, unit: Ingredient['unit']) => Promise<Ingredient>
  close: () => void
  saved: (message: string) => void
}

const template = 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + csvHeader + '\r\n')

function review(draft: Draft, ingredients: IngredientIndex) {
  try {
    return { invoice: reviewInvoice(draft, ingredients) }
  } catch (reason) {
    return { problem: reason instanceof Error ? reason.message : 'Verifică datele facturii.' }
  }
}

export function InvoiceDialog({ slug, venueLabel, source, ingredients, close, saved, createIngredient }: Props) {
  const paste = source === 'paste'
  const [csv, setCsv] = useState('')
  const [draft, setDraft] = useState<Draft>()
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const requestId = useRequestId()
  const result = draft && review(draft, ingredients)
  const invoice = result?.invoice
  const title = useRef<HTMLHeadingElement>(null)
  const pasteField = useRef<HTMLTextAreaElement>(null)
  const saveError = useRef<HTMLParagraphElement>(null)
  const reviewing = !!draft

  useLayoutEffect(() => {
    if (reviewing) title.current?.focus()
    else pasteField.current?.focus()
  }, [reviewing])

  useLayoutEffect(() => {
    if (error) (pasteField.current ?? saveError.current)?.focus()
  }, [error])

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
      edit(await readInvoice(file, ingredients))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Verifică fișierul ales.')
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !confirmed || !invoice) return
    setBusy(true)
    setError('')
    try {
      await receiveInvoice(slug, invoice, requestId(invoice))
      saved('Factura ' + invoice.number + ' a fost recepționată. Stocul și costurile au fost actualizate.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am primit confirmarea recepției.')
      setConfirmed(false)
      setBusy(false)
    }
  }

  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title" ref={title} tabIndex={-1}>{draft ? 'Verifică recepția' : paste ? 'Lipește CSV' : 'Încarcă factura'}</h2>
    <p>Locația de recepție · <strong>{venueLabel}</strong></p>
    {!draft ? <div className="inv-fields inv-file">
      {paste ? <>
        <p id="csv-help">Copiază din ChatGPT doar textul CSV, inclusiv antetul. Verifică valorile cu factura originală.</p>
        <label>Datele facturii
          <textarea ref={pasteField} rows={6} disabled={busy} value={csv} spellCheck={false} autoCapitalize="off"
            aria-invalid={!!error} aria-describedby={error ? 'csv-help csv-error' : 'csv-help'} placeholder={csvHeader}
            onChange={event => { setCsv(event.target.value); setError('') }} />
        </label>
      </> : <>
        <label>Factură în lei
          <input type="file" accept=".csv,.xml" disabled={busy} onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void load(file)
          }} />
        </label>
        <p>CSV în UTF-8 sau XML UBL din e-Factura.</p>
        <a href={template} download="model-factura.csv">Descarcă modelul CSV</a>
      </>}
      <small>Maximum 2 MB și 100 de linii. O linie pentru fiecare ingredient. Folosește data AAAA-LL-ZZ, unitatea kg, l sau buc și prețul unitar în lei fără TVA.</small>
      {error && <p role="alert" id="csv-error" className="error">{error}</p>}
      {paste && <button className="primary" disabled={busy || !csv.trim()}
        onClick={() => void load(new File([csv], 'factura.csv'))}>Verifică factura</button>}
      {busy && <p role="status">Se citește factura…</p>}
    </div> : <form onSubmit={submit} className="edit-form inv-invoice">
      <fieldset disabled={busy} className="inv-fields">
        <div className="inv-row">
          <label>Furnizor<input required maxLength={100} value={draft.supplier}
            onChange={e => edit({ ...draft, supplier: e.target.value })} /></label>
          <label>Număr factură<input required maxLength={60} value={draft.number}
            onChange={e => edit({ ...draft, number: e.target.value })} /></label>
          <label>Data emiterii<input required type="date" value={draft.issued_on}
            onChange={e => edit({ ...draft, issued_on: e.target.value })} /></label>
        </div>
        <div className="inv-row">
          <h3>Ingrediente · {draft.lines.length}</h3>
          <button type="button" className="text-button" onClick={() => edit()}>{paste ? 'Înapoi la CSV' : 'Alt fișier'}</button>
        </div>
        <small>Verifică asocierile și elimină liniile care nu intră în stoc. Transformăm g în kg și ml în l. Prețurile nete se rotunjesc la bani.</small>
        {draft.lines.map(line => <LineEditor key={line.index} line={line} ingredients={ingredients} create={create}
          change={value => edit({ ...draft, lines: draft.lines.map(row => row === line ? value : row) })}
          remove={() => edit({ ...draft, lines: draft.lines.filter(row => row !== line) })} />)}
        {invoice ? <>
          <div className="inv-row inv-invoice-total">
            <span>Valoare stoc fără TVA</span><strong>{money(totalCost(invoice.lines, ingredients))}</strong>
          </div>
          <label className="stock"><input type="checkbox" required checked={confirmed}
            onChange={e => setConfirmed(e.target.checked)} />
            Confirm cantitățile primite și costurile unitare.</label>
        </> : <p className="error" role="status">{result?.problem}</p>}
      </fieldset>
      {error && <p role="alert" className="error" tabIndex={-1} ref={saveError}>{error}</p>}
      <button className="primary" disabled={!invoice || !confirmed || busy}>
        {busy ? 'Se înregistrează…' : 'Confirmă recepția'}
      </button>
    </form>}
  </Dialog>
}
