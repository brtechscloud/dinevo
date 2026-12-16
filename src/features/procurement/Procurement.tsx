import { useEffect, useRef, useState } from 'react'
import { db } from '../../shared/api/supabase'
import type { WorkspaceProps } from '../../shared/workspace'
import './procurement.css'

type Item = { id: string; name: string; unit: string; stock: number; minimum: number }
type Supplier = {
  id: string
  name: string
  contact: string
  email: string
  terms: string
  active: boolean
  ingredients: string[]
}
type Price = {
  ingredient_id: string
  unit_bani: number
  recorded_at: string
  reason: string
  supplier: string
}
type Line = { ingredient_id: string; quantity: number; unit_bani: number | null; remaining: number }
type Order = {
  id: string
  supplier: string
  status: 'open' | 'received' | 'cancelled'
  delivery_date: string | null
  delivery: string | null
  created_at: string
  lines: Line[]
}
type Delivery = {
  id: string
  supplier: string
  number: string
  lines: { ingredient_id: string; quantity: number }[]
}
type Data = {
  costs: boolean
  suppliers: Supplier[]
  ingredients: Item[]
  usage: { ingredient_id: string; quantity: number }[]
  prices: Price[]
  orders: Order[]
  deliveries: Delivery[]
}
type Draft = { ingredient_id: string; quantity: string; price: string }

async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(name as never, args as never)
  if (error)
    throw new Error(
      error.code === '42501'
        ? 'Nu ai acces la această operațiune.'
        : error.code === '40001' || error.code === 'PT409'
          ? 'Datele s-au schimbat. Verifică lista înainte de a continua.'
          : error.code === '23505'
            ? 'Furnizorul sau asocierea există deja.'
            : 'Operațiunea nu a fost confirmată. Verifică lista înainte de a încerca din nou.',
    )
  return data as unknown
}
const lei = (n: number) =>
  (n / 100).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const number = (n: number) =>
  n.toLocaleString('ro-RO', { maximumFractionDigits: 3, useGrouping: false })
const date = (d: string) => new Date(d).toLocaleDateString('ro-RO')
const parse = (s: string, digits: number) => {
  if (!new RegExp('^\\d{1,6}([.,]\\d{1,' + digits + '})?$').test(s.trim()))
    throw new Error('Verifică numerele introduse.')
  return Number(s.trim().replace(',', '.'))
}
const emptySupplier = (): Supplier => ({
  id: '',
  name: '',
  contact: '',
  email: '',
  terms: '',
  active: true,
  ingredients: [],
})
const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' }).format(new Date())

export function Procurement({ slug, revision, refresh }: WorkspaceProps) {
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
    rpc('procurement_overview', { venue_slug: slug })
      .then((value) => {
        if (alive) {
          setData(value as Data)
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
  const linked = new Set(
    data.orders.filter((o) => o.status === 'open' && o.delivery).map((o) => o.delivery),
  )
  const incoming = (id: string) =>
    data.orders
      .filter((o) => o.status === 'open')
      .reduce((n, o) => n + (o.lines.find((l) => l.ingredient_id === id)?.remaining ?? 0), 0) +
    data.deliveries
      .filter((d) => !linked.has(d.id))
      .reduce(
        (n, d) =>
          n + d.lines.filter((l) => l.ingredient_id === id).reduce((a, l) => a + l.quantity, 0),
        0,
      )
  const suggestions = data.ingredients
    .map((i) => {
      const usage = data.usage.find((u) => u.ingredient_id === i.id)?.quantity ?? 0
      const needed =
        Math.ceil(Math.max(0, i.minimum + (usage * 7) / 30 - i.stock - incoming(i.id)) * 1000) /
        1000
      return { ...i, usage, needed }
    })
    .filter((i) => i.needed > 0)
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
    await rpc('supplier_save', {
      venue_slug: slug,
      supplier_id: profile.id || null,
      supplier_name: profile.name,
      contact_name: profile.contact,
      contact_email: profile.email,
      payment_terms: profile.terms,
      ingredient_ids: profile.ingredients,
      enabled: profile.active,
    })
    setProfile(undefined)
    setNotice('Furnizor salvat.')
    reloadData()
  }
  function lines() {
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
    const id = (await rpc('supply_order', {
      venue_slug: slug,
      supplier_id: supplier,
      delivery_date: day,
      lines: entries,
      request_id: request.current,
    })) as string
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
  function orderText(o: Order) {
    return [
      'Comandă de aprovizionare ' + o.id,
      'Furnizor: ' + o.supplier,
      'Locație: ' + slug,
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
        (data!.suppliers.find((s) => s.name === o.supplier)?.terms || 'Conform acordului'),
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
      <details>
        <summary>Furnizori</summary>
        <button type="button" onClick={() => setProfile(emptySupplier())}>
          Adaugă furnizor
        </button>
        {data.suppliers.map((s) => (
          <p key={s.id}>
            {s.name} {s.active ? '' : '· Inactiv'}{' '}
            <button
              type="button"
              onClick={() => setProfile({ ...s, ingredients: [...s.ingredients] })}
            >
              Editează
            </button>
          </p>
        ))}
        {profile && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void run(saveProfile)
            }}
          >
            {(['name', 'contact', 'email', 'terms'] as const).map((field, n) => (
              <label key={field}>
                {['Denumire', 'Persoană de contact', 'E-mail', 'Condiții comerciale'][n]}
                <input
                  required={field === 'name'}
                  type={field === 'email' ? 'email' : 'text'}
                  value={profile[field]}
                  onChange={(e) => setProfile({ ...profile, [field]: e.target.value })}
                />
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                checked={profile.active}
                onChange={(e) => setProfile({ ...profile, active: e.target.checked })}
              />{' '}
              Activ
            </label>
            <fieldset>
              <legend>Ingrediente furnizate</legend>
              {data.ingredients.map((i) => (
                <label key={i.id}>
                  <input
                    type="checkbox"
                    checked={profile.ingredients.includes(i.id)}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        ingredients: e.target.checked
                          ? [...profile.ingredients, i.id]
                          : profile.ingredients.filter((id) => id !== i.id),
                      })
                    }
                  />{' '}
                  {i.name} · {i.unit}
                </label>
              ))}
            </fieldset>
            <button disabled={busy}>Salvează furnizorul</button>{' '}
            <button type="button" onClick={() => setProfile(undefined)}>
              Renunță
            </button>
          </form>
        )}
      </details>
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
              Stoc {number(i.stock)} · În așteptare {number(incoming(i.id))} · Consum{' '}
              {number(i.usage)}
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
      <h3>Pregătește comanda</h3>
      <label>
        Furnizor
        <select
          value={supplier}
          onChange={(e) => {
            setSupplier(e.target.value)
            setDraft((d) => d.map((l) => ({ ...l, price: '' })))
            setReview(false)
          }}
        >
          <option value="">Alege furnizorul</option>
          {data.suppliers
            .filter((s) => s.active)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Data livrării
        <input
          type="date"
          min={today()}
          value={day}
          onChange={(e) => {
            setDay(e.target.value)
            setReview(false)
          }}
        />
      </label>
      <label>
        Adaugă ingredient
        <select value="" onChange={(e) => add(e.target.value)}>
          <option value="">Alege ingredientul</option>
          {data.ingredients
            .filter((i) => !draft.some((d) => d.ingredient_id === i.id))
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} · {i.unit}
                {selected?.ingredients.includes(i.id) ? ' · furnizat' : ''}
              </option>
            ))}
        </select>
      </label>
      {draft.map((l) => (
        <div key={l.ingredient_id} className="procurement-row">
          <strong>
            {item(l.ingredient_id)?.name} · {item(l.ingredient_id)?.unit}
          </strong>
          <label>
            Cantitate
            <input
              value={l.quantity}
              onChange={(e) => changeLine(l.ingredient_id, 'quantity', e.target.value)}
            />
          </label>
          {data.costs && (
            <label>
              Preț lei/unitate (opțional)
              <input
                value={l.price}
                onChange={(e) => changeLine(l.ingredient_id, 'price', e.target.value)}
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => {
              setDraft((d) => d.filter((x) => x !== l))
              setReview(false)
            }}
          >
            Elimină
          </button>
        </div>
      ))}
      {!review ? (
        <button
          type="button"
          disabled={!draft.length || !selected}
          onClick={() => {
            try {
              lines()
              setError('')
              setReview(true)
            } catch (e) {
              setError((e as Error).message)
            }
          }}
        >
          Verifică comanda
        </button>
      ) : (
        <div>
          <p>
            Confirmă {draft.length} linii pentru {selected?.name}, livrare {day}.
          </p>
          <button disabled={busy} onClick={() => void run(place)}>
            Aprobă și creează comanda
          </button>
        </div>
      )}
      <details>
        <summary>Istoric prețuri</summary>
        {!data.costs && <p>Prețurile necesită acces la costuri.</p>}
        {data.costs &&
          data.ingredients.map((i) => {
            const history = prices(i.id)
            const vendors = [...new Set(history.map((p) => p.supplier))]
            return vendors.length ? (
              <div key={i.id}>
                <strong>
                  {i.name} · {i.unit}
                </strong>
                {vendors.map((vendor) => {
                  const entries = history.filter((p) => p.supplier === vendor)
                  const current = entries[0],
                    previous = entries[1]
                  return (
                    <p key={vendor}>
                      {vendor} · {lei(current.unit_bani)} lei/{i.unit} · {date(current.recorded_at)}
                      {previous && current.unit_bani > previous.unit_bani
                        ? ' · Creștere de ' + lei(current.unit_bani - previous.unit_bani) + ' lei'
                        : ''}
                      <small>
                        {entries
                          .slice(0, 5)
                          .map(
                            (p) =>
                              date(p.recorded_at) + ' · ' + lei(p.unit_bani) + ' lei · ' + p.reason,
                          )
                          .join(' | ')}
                      </small>
                    </p>
                  )
                })}
              </div>
            ) : null
          })}
      </details>
      <h3>Comenzi</h3>
      <p>
        Asociază factura înainte de prima recepție pentru a evita înregistrarea dublă a livrării.
      </p>
      {data.orders.map((o) => (
        <div key={o.id} className="procurement-row">
          <span>
            <strong>{o.supplier}</strong> ·{' '}
            {o.status === 'open'
              ? 'Deschisă'
              : o.status === 'received'
                ? 'Recepționată'
                : 'Anulată'}
            <small>
              {o.delivery_date
                ? 'Livrare ' + date(o.delivery_date + 'T12:00:00')
                : date(o.created_at)}{' '}
              · {o.lines.length} linii
            </small>
            {o.delivery && <small>Asociată unei facturi. Recepția se face în Facturi.</small>}
          </span>
          <button type="button" onClick={() => setDocument(o)}>
            Document
          </button>
          {o.status === 'open' &&
            !!o.delivery_date &&
            !o.delivery &&
            data.deliveries.filter(
              (d) => d.supplier.toLowerCase() === o.supplier.toLowerCase() && !linked.has(d.id),
            ).length > 0 && (
              <label>
                Asociază factura
                <select
                  value=""
                  disabled={busy}
                  onChange={(e) =>
                    void run(async () => {
                      await rpc('supply_link', {
                        venue_slug: slug,
                        purchase_id: o.id,
                        delivery_id: e.target.value,
                      })
                      setNotice('Factura a fost asociată. Confirmă recepția în Facturi.')
                      reloadData()
                    })
                  }
                >
                  <option value="">Alege livrarea</option>
                  {data.deliveries
                    .filter(
                      (d) =>
                        d.supplier.toLowerCase() === o.supplier.toLowerCase() && !linked.has(d.id),
                    )
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.number}
                      </option>
                    ))}
                </select>
              </label>
            )}
        </div>
      ))}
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
