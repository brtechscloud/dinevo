import { useEffect, useState, type FormEvent } from 'react'
import { ChevronDown, ShoppingBag } from 'lucide-react'
import type { Menu, Product } from '../menu/model'
import { lei, type Modifier } from '../orders/model'
import { getOptions, type Selection } from './api'
import { Quantity } from './Quantity'

type Props = { menu: Menu, productId?: string, busy: boolean, add: (selection: Selection) => void }

export function Products({ menu, productId, busy, add }: Props) {
  const [selected, select] = useState(productId ?? '')
  const [options, setOptions] = useState<Map<string, Modifier[]>>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const available = menu.products.filter(item => item.available)
  const current = selected ? available.find(item => item.id === selected) : available[0]

  useEffect(() => {
    const controller = new AbortController()
    getOptions(menu.slug, controller.signal).then(result => {
      if (!controller.signal.aborted) setOptions(result)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [menu.slug, attempt])

  if (!current) return available.length ? <>
    <p role="alert">Produsul ales nu mai este disponibil.</p>
    <button className="text-button" onClick={() => select('')}>Alege alt produs</button>
  </> : <p>Nu sunt produse disponibile acum.</p>
  if (failed) return <div role="alert">
    <p>Opțiunile nu sunt disponibile.</p>
    <button className="text-button" onClick={() => { setFailed(false); retry(n => n + 1) }}>Reîncearcă</button>
  </div>
  if (!options) return <p role="status">Se încarcă opțiunile…</p>
  const modifiers = options.get(current.id)
  return <>
    <label>Produs
      <span className="select-field">
        <select value={current.id} disabled={busy} onChange={event => select(event.target.value)}>
          {menu.categories.map(category => {
            const products = available.filter(item => item.category_id === category.id)
            return products.length ? <optgroup label={category.name} key={category.id}>
              {products.map(item => <option key={item.id} value={item.id}>{item.name} · {lei(item.price_bani)}</option>)}
            </optgroup> : null
          })}
        </select>
        <ChevronDown aria-hidden="true"/>
      </span>
    </label>
    {modifiers
      ? <Customize key={current.id} product={current} modifiers={modifiers} busy={busy} add={add}/>
      : <p role="alert">Produsul s-a schimbat. Reîncarcă meniul.</p>}
  </>
}

type CustomizeProps = Pick<Props, 'busy' | 'add'> & { product: Product, modifiers: Modifier[] }

function Customize({ product, modifiers, busy, add }: CustomizeProps) {
  const [picks, setPicks] = useState<string[]>([])
  const [quantity, setQuantity] = useState(1)
  const extras = modifiers.filter(item => picks.includes(item.id))
  const unit = extras.reduce((price, item) => price + item.price_bani, product.price_bani)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const note = String(new FormData(event.currentTarget).get('note') ?? '').trim()
    add({ product_id: product.id, quantity, modifier_ids: picks, note })
  }

  return <form className="order-section" onSubmit={submit}>
    {modifiers.length > 0 && <fieldset className="order-options" disabled={busy}>
      <legend>Opțiuni</legend>
      {modifiers.map(item => <label key={item.id}>
        <input type="checkbox" checked={picks.includes(item.id)} onChange={event => setPicks(event.target.checked
          ? [...picks, item.id] : picks.filter(id => id !== item.id))}/>
        {item.name}
        {item.price_bani > 0 && <span>+{lei(item.price_bani)}</span>}
      </label>)}
    </fieldset>}
    <label>Observații
      <textarea name="note" rows={2} maxLength={200} disabled={busy} placeholder="Opțional" />
    </label>
    <div className="order-row">
      <span>Cantitate{product.portion ? ' · ' + product.portion : ''}</span>
      <Quantity name={product.name} quantity={quantity} change={setQuantity} busy={busy}/>
    </div>
    <div className="order-row"><span>Preț pe bucată</span><strong>{lei(unit)}</strong></div>
    <button className="primary" disabled={busy}><ShoppingBag/>Adaugă în coș · {lei(quantity * unit)}</button>
  </form>
}
