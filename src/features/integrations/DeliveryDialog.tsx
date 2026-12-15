import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FileUp, Plus, Trash2 } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import type { Point } from '../../shared/workspace'
import { asLei } from '../menu/model'
import { fetchMenu } from '../menu/api'
import { sendDelivery } from './api'
import { download, newLine, readDelivery, total, type Delivery, type DeliveryLine, type ProductChoice } from './model'

type Props = {
  slug: string
  points: Point[]
  close: () => void
  done: (label: string) => void
}

export function DeliveryDialog({ slug, points, close, done }: Props) {
  const [products, setProducts] = useState<ProductChoice[]>()
  const [pointId, setPointId] = useState(points[0]?.id ?? '')
  const [draft, setDraft] = useState<Delivery>({ source: '', reference: '', items: [] })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const pickup = points.find(p => p.id === pointId)

  useEffect(() => {
    const request = new AbortController()
    fetchMenu(slug, request.signal).then(menu => {
      if (request.signal.aborted) return
      const available = menu.products.filter(p => p.available)
      setProducts(available)
      if (available.length) setDraft(d => ({ ...d, items: [newLine(available[0])] }))
      else setError('Pentru o livrare ai nevoie de cel puțin un produs disponibil în meniu.')
    }).catch(() => {
      if (!request.signal.aborted) setError('Nu am putut citi meniul. Redeschide formularul.')
    })
    return () => request.abort()
  }, [slug])

  async function loadFile(file: File) {
    if (!products) return
    setError('')
    setBusy(true)
    try {
      setDraft(await readDelivery(file, products))
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof SyntaxError)
        ? reason.message : 'Fișierul nu poate fi citit. Verifică formatul JSON.')
    } finally {
      setBusy(false)
    }
  }

  function changeLine(index: number, patch: Partial<DeliveryLine>) {
    setDraft({ ...draft, items: draft.items.map((item, i) => i === index ? { ...item, ...patch } : item) })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !pickup) return
    setBusy(true)
    setError('')
    try {
      await sendDelivery(slug, pointId, draft)
      done(`${draft.source} · ${draft.reference} · Comandă trimisă pentru ${pickup.label}.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Verifică lista de livrări.')
      setBusy(false)
    }
  }

  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title">Livrare nouă</h2>
    {!products && !error && <p role="status">Se încarcă oferta…</p>}
    {products && products.length > 0 && <form className="dv-section dv-delivery-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className="dv-tools">
          <input type="file" accept=".json,application/json" hidden ref={fileInput} onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void loadFile(file)
          }} />
          <button type="button" className="dv-secondary" onClick={() => fileInput.current?.click()}>
            <FileUp aria-hidden /> Importă JSON
          </button>
          <button type="button" className="text-button" onClick={() => download(`livrare-${slug}`, draft)}>Descarcă modelul</button>
          <button type="button" className="text-button" onClick={() => download(`produse-${slug}`,
            products.map(p => ({ product_id: p.id, name: p.name, unit_bani: p.price_bani })))}>
            Descarcă produsele
          </button>
        </div>
        <div className="dv-delivery-fields">
          <label>Partener
            <input required maxLength={40} value={draft.source}
              onChange={e => setDraft({ ...draft, source: e.target.value })} />
          </label>
          <label>Nr. comandă
            <input required maxLength={40} value={draft.reference}
              onChange={e => setDraft({ ...draft, reference: e.target.value })} />
          </label>
        </div>
        <label>Punct de ridicare
          <select required value={pickup?.id ?? ''} onChange={e => setPointId(e.target.value)}>
            {!pickup && <option value="">Alege un punct liber</option>}
            {points.map(p => <option key={p.id} value={p.id}>{p.label} · {p.zone}</option>)}
          </select>
        </label>
        {draft.items.map((line, index) => <div key={index} className="dv-delivery-line">
          <label>Produs {index + 1}
            <select value={line.product_id} onChange={e => {
              const product = products.find(p => p.id === e.target.value)
              if (product) changeLine(index, { product_id: product.id, unit_bani: product.price_bani })
            }}>
              {products.map(p => <option key={p.id} value={p.id}>{p.name} · {asLei(p.price_bani)} lei</option>)}
            </select>
          </label>
          <label>Bucăți
            <input type="number" min={1} max={99} required value={line.quantity || ''}
              onChange={e => changeLine(index, { quantity: Number(e.target.value) })} />
          </label>
          {draft.items.length > 1 && <IconButton label={`Șterge produsul ${index + 1}`}
            onClick={() => setDraft({ ...draft, items: draft.items.filter((_, i) => i !== index) })}>
            <Trash2 aria-hidden />
          </IconButton>}
          <input aria-label={`Observații pentru produsul ${index + 1}`} maxLength={100}
            placeholder="Observații pentru preparare" value={line.note ?? ''}
            onChange={e => changeLine(index, { note: e.target.value })} />
        </div>)}
        {draft.items.length < 20 && <button type="button" className="dv-secondary"
          onClick={() => setDraft({ ...draft, items: [...draft.items, newLine(products[0])] })}>
          <Plus aria-hidden /> Adaugă produs
        </button>}
        {!points.length && <p role="status">Toate punctele sunt ocupate. Eliberează o masă sau un loc la bar.</p>}
        <button className="primary" disabled={!pickup || !draft.source.trim() || !draft.reference.trim()}>
          Trimite comanda · {asLei(total(draft.items))} lei
        </button>
      </fieldset>
    </form>}
    {error && <p role="alert" className="error">{error}</p>}
  </Dialog>
}
