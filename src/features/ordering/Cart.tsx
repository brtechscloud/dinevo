import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Send } from 'lucide-react'
import { lei, subtotal } from '../orders/model'
import type { CartItem } from './api'
import { OrderLine } from './OrderLine'
import { Quantity } from './Quantity'

type Props = {
  items: CartItem[], busy: boolean, addMore: () => void,
  change: (itemId: string, quantity: number) => void, submit: (shared: boolean) => void
}

type Preview = { lines: CartItem[], shared: boolean }

function Review({ preview, items, busy, submit, back }: Pick<Props, 'items' | 'busy' | 'submit'> & {
  preview: Preview, back: () => void
}) {
  const { lines, shared } = preview
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => { heading.current?.focus() }, [])
  const current = items.filter(item => shared || item.mine)
  const changed = current.length !== lines.length || current.some((item, index) => {
    const seen = lines[index]
    return !item.valid || item.id !== seen.id || item.quantity !== seen.quantity || item.unit_bani !== seen.unit_bani
  })
  return <>
    <h3 className="order-heading" tabIndex={-1} ref={heading}>{shared ? 'Comanda comună' : 'Comanda mea'}</h3>
    <div className="order-lines">
      {lines.map(item => <div key={item.id} className="order-line">
        <OrderLine item={item}/>
        {shared && <span>{item.mine ? 'Adăugat de tine' : 'Adăugat de altcineva'}</span>}
      </div>)}
    </div>
    <div className="order-row order-total"><strong>Total de trimis</strong><strong>{lei(subtotal(lines))}</strong></div>
    {changed ? <p className="error" role="alert">Coșul s-a schimbat. Verifică noul conținut înainte de confirmare.</p> :
      <p>Personalul va verifica această comandă. Produsele intră pe nota de plată după acceptare.</p>}
    <button className="primary" disabled={busy || changed} onClick={() => submit(shared)}>
      <Send aria-hidden />Confirmă și trimite
    </button>
    <button className="text-button" disabled={busy} onClick={back}>Înapoi la coș</button>
  </>
}

export function Cart({ items, busy, addMore, change, submit }: Props) {
  const [sendAll, setSendAll] = useState(false)
  const [preview, review] = useState<Preview>()
  const sharedCart = items.some(item => !item.mine)
  const shared = sharedCart && sendAll
  const chosen = items.filter(item => item.mine || shared)
  if (preview) return <Review {...{ preview, items, busy, submit }} back={() => review(undefined)} />
  if (!items.length) return <>
    <p>Coșul este gol.</p>
    <button className="primary" onClick={addMore}>Alege produse</button>
  </>

  return <>
    <div className="order-lines">
      {items.map(item => <div key={item.id} className="order-line">
        <OrderLine item={item}/>
        {!item.valid && <span className="error">{item.mine
          ? 'Produsul s-a schimbat. Șterge-l și adaugă-l din nou.'
          : 'Produsul trebuie eliminat de persoana care l-a adăugat.'}</span>}
        <div className="order-row">
          <span>{item.mine ? 'Adăugat de tine' : 'Adăugat de altcineva'}</span>
          {item.mine && (item.valid
            ? <Quantity name={item.name} quantity={item.quantity} busy={busy} removable
                change={quantity => change(item.id, quantity)}/>
            : <button className="text-button" disabled={busy} onClick={() => change(item.id, 0)}>Șterge</button>)}
        </div>
      </div>)}
    </div>
    {sharedCart && <label className="stock">
      <input type="checkbox" checked={shared} onChange={event => setSendAll(event.target.checked)} disabled={busy}/>
      Include produsele celorlalți
    </label>}
    <div className="order-row order-total"><strong>{shared ? 'Total comun' : 'Totalul meu'}</strong>
      <strong>{lei(subtotal(chosen))}</strong></div>
    <button disabled={busy || !chosen.length || chosen.some(item => !item.valid)} className="primary"
      onClick={() => review({ lines: chosen, shared })}>
      Verifică comanda <ArrowRight aria-hidden />
    </button>
    <button className="text-button" disabled={busy} onClick={addMore}>Mai adaugă produse</button>
  </>
}
