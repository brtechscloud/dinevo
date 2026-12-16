import { useEffect, useRef, useState } from 'react'
import type { WorkspaceProps } from '../../shared/workspace'
import { overview, saveSupplier, placeOrder, linkDelivery, cancelOrder } from './api'
import {
  date,
  lei,
  number,
  parse,
  suggestions as getSuggestions,
  today,
  type Data,
  type Draft,
  type Order,
  type Supplier,
} from './model'
import { SupplierProfiles } from './SupplierProfiles'
import { PriceHistory } from './PriceHistory'
import { OrderEditor } from './OrderEditor'
import { OrdersView } from './OrdersView'
import './procurement.css'

export function Procurement({
  slug,
  revision,
  refresh,
  onReceive,
}: WorkspaceProps & {
  onReceive?: (orderId: string) => void
}) {
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [profile, setProfile] = useState<Supplier>()
  const [supplier, setSupplier] = useState('')
  const [day, setDay] = useState(today)
  const [draft, setDraft] = useState<Draft[]>([])
  const [review, setReview] = useState(false)
  const [document, setDocument] = useState<Order>()
  const request = useRef(crypto.randomUUID())
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let alive = true
    overview(slug)
      .then((value) => {
        if (alive) {
          setData(value)
          setError('')
        }
      })
      .catch((e) => {
        if (alive) setError(e.message)
      })
    return () => {
      alive = false
    }
  }, [slug, revision, reload])
  const reloadData = () => {
    setReload((n) => n + 1)
    refresh()
  }
  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operațiunea a eșuat.')
    } finally {
      setBusy(false)
    }
  }
  if (!data) return <p role={error ? 'alert' : 'status'}>{error || 'Se încarcă aprovizionarea…'}</p>
  const item = (id: string) => data.ingredients.find((i) => i.id === id)
  const selected = data.suppliers.find((s) => s.id === supplier)
  const suggestions = getSuggestions(data)
  const prices = (id: string) => data.prices.filter((p) => p.ingredient_id === id)
  const priceFor = (id: string) => prices(id).find((p) => p.supplier === selected?.name)?.unit_bani
  function add(id: string, quantity = 1) {
    if (draft.some((d) => d.ingredient_id === id)) return
    const price = priceFor(id)
    setDraft((d) => [
      ...d,
      {
        ingredient_id: id,
        quantity: number(quantity),
        price: price === undefined ? '' : lei(price),
      },
    ])
    setReview(false)
  }
  function changeLine(id: string, field: 'quantity' | 'price', value: string) {
    setDraft((d) => d.map((l) => (l.ingredient_id === id ? { ...l, [field]: value } : l)))
    setReview(false)
  }
  async function saveProfile() {
    if (!profile) return
    await saveSupplier(slug, profile)
    setProfile(undefined)
    setNotice('Furnizor salvat.')
    reloadData()
  }
  const lines = () => {
    if (!selected?.active || !draft.length || day < today())
      throw new Error('Alege furnizorul, data și cel puțin un ingredient.')
    return draft.map((l) => {
      const quantity = parse(l.quantity, 3)
      if (!quantity) throw new Error('Cantitatea trebuie să fie pozitivă.')
      return {
        ingredient_id: l.ingredient_id,
        quantity,
        unit_bani: data.costs && l.price.trim() ? Math.round(parse(l.price, 2) * 100) : null,
      }
    })
  }
  async function place() {
    const entries = lines()
    const id = await placeOrder(slug, supplier, day, entries, request.current)
    setDocument({
      id,
      supplier: selected!.name,
      status: 'open',
      delivery_date: day,
      delivery: null,
      created_at: new Date().toISOString(),
      lines: entries.map((l) => ({ ...l, remaining: l.quantity })),
    })
    setDraft([])
    setReview(false)
    request.current = crypto.randomUUID()
    setNotice('Comanda a fost creată. Poți pregăti documentul pentru furnizor.')
    reloadData()
  }
  const orderText = (o: Order) => {
    return [
      'Comandă de aprovizionare ' + o.id,
      'Furnizor: ' + o.supplier,
      'Locație de livrare · ' + data.location,
      'Livrare: ' + (o.delivery_date ? date(o.delivery_date + 'T12:00:00') : 'Nespecificată'),
      ...o.lines.map(
        (l) =>
          (item(l.ingredient_id)?.name ?? l.ingredient_id) +
          ' · ' +
          number(l.quantity) +
          ' ' +
          (item(l.ingredient_id)?.unit ?? '') +
          (l.unit_bani === null ? '' : ' · ' + lei(l.unit_bani) + ' lei/unitate'),
      ),
      'Condiții: ' +
        (data.suppliers.find((s) => s.name === o.supplier)?.terms || 'Conform acordului'),
    ].join('\n')
  }
  return (
    <section className="procurement">
      <h2>Aprovizionare</h2>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <SupplierProfiles
        data={data}
        profile={profile}
        setProfile={setProfile}
        busy={busy}
        onSave={() => run(saveProfile)}
      />
      <h3>Necesar sugerat</h3>
      <p>
        Consum înregistrat în ultimele 30 de zile de la activarea evidenței, pentru 7 zile de
        acoperire plus minimul de stoc. Livrările deschise sunt scăzute din necesar.
      </p>
      {!suggestions.length && <p>Nu sunt necesare completări acum.</p>}
      {suggestions.map((i) => (
        <div key={i.id} className="procurement-row">
          <span>
            <strong>{i.name}</strong> · {number(i.needed)} {i.unit}
            <small>
              Stoc {number(i.stock)} · În așteptare {number(i.expected)} · Consum {number(i.usage)}
            </small>
          </span>
          <button
            type="button"
            disabled={draft.some((d) => d.ingredient_id === i.id)}
            onClick={() => add(i.id, i.needed)}
          >
            Selectează
          </button>
        </div>
      ))}
      <OrderEditor
        data={data}
        supplier={supplier}
        selected={selected}
        day={day}
        draft={draft}
        review={review}
        busy={busy}
        setSupplier={setSupplier}
        setDay={setDay}
        setDraft={setDraft}
        setReview={setReview}
        setError={setError}
        add={add}
        changeLine={changeLine}
        lines={lines}
        place={place}
        run={run}
      />
      <PriceHistory data={data} />
      <OrdersView
        onReceive={onReceive}
        data={data}
        busy={busy}
        onDocument={setDocument}
        onCancel={(purchase) =>
          run(async () => {
            await cancelOrder(slug, purchase)
            setNotice('Comanda a fost anulată.')
            reloadData()
          })
        }
        onLink={(purchase, delivery) =>
          run(async () => {
            await linkDelivery(slug, purchase, delivery)
            setNotice('Factura a fost asociată. Confirmă recepția în Facturi.')
            reloadData()
          })
        }
      />
      {document && (
        <div className="procurement-document">
          <h3>Comandă pentru furnizor</h3>
          <pre>{orderText(document)}</pre>
          <div className="procurement-actions">
            <button type="button" onClick={() => window.print()}>
              Tipărește
            </button>
            <a
              href={
                'mailto:' +
                encodeURIComponent(
                  data.suppliers.find((s) => s.name === document.supplier)?.email ?? '',
                ) +
                '?subject=' +
                encodeURIComponent('Comandă ' + document.id) +
                '&body=' +
                encodeURIComponent(orderText(document))
              }
            >
              Deschide e-mail
            </a>
            <button type="button" onClick={() => setDocument(undefined)}>
              Închide
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
