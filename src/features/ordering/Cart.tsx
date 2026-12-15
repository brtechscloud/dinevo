import { useState } from 'react'
import { Send } from 'lucide-react'
import { lei, statusLabel, type Ticket } from '../orders/model'
import type { CartItem, Order } from './api'
import { Quantity } from './Quantity'

function Item({ item }: {item: CartItem | Ticket}) {
  return <>
    <div className="order-row">
      <strong>{item.quantity} × {item.name}</strong>
      <strong>{lei(item.quantity * item.unit_bani)}</strong>
    </div>
    {item.modifiers.length > 0 && <p>{item.modifiers.map(option => option.name).join(', ')}</p>}
    {item.note && <p>{item.note}</p>}
  </>
}

type Props = {
  items: CartItem[], busy: boolean, addMore: () => void,
  change: (itemId: string, quantity: number) => void, submit: (shared: boolean) => void
}

export function Cart({ items, busy, addMore, change, submit }: Props) {
  const [sendAll, setSendAll] = useState(false)
  const sharedCart = items.some(item => !item.mine)
  const shared = sharedCart && sendAll
  const chosen = items.filter(item => item.mine || shared)
  const total = chosen.reduce((sum, item) => sum + item.unit_bani * item.quantity, 0)
  if (!items.length) return <>
    <p>Coșul este gol.</p>
    <button className="primary" onClick={addMore}>Alege produse</button>
  </>

  return <>
    <div className="order-lines">
      {items.map(item => <div key={item.id} className="order-line">
        <Item item={item}/>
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
    <button disabled={busy || !chosen.length || chosen.some(item => !item.valid)} className="primary"
      onClick={() => submit(shared)}>
      <Send/>{shared ? 'Trimite tot coșul' : 'Trimite comanda mea'} · {lei(total)}
    </button>
  </>
}

export function Bill({ order }: {order: Order}) {
  const { items, bill } = order
  const own = items.filter(item => item.mine).reduce((sum, item) => sum + item.unit_bani * item.quantity, 0)
  if (!items.length) return <p>Încă nu ai comenzi trimise.</p>
  return <>
    <div className="order-lines">
      {items.map(item => <div key={item.id} className="order-line">
        <Item item={item}/>
        <div className="order-row">
          <span>{item.mine ? 'Comanda ta' : 'Comandă comună'}</span>
          <strong>{statusLabel[item.status]}</strong>
        </div>
      </div>)}
    </div>
    <div className="order-summary">
      <div className="order-row"><span>Produsele tale</span><span>{lei(own)}</span></div>
      <div className="order-row"><span>Total comun</span><span>{lei(bill.total_bani)}</span></div>
      <div className="order-row"><span>Achitat</span><span>{lei(bill.paid_bani)}</span></div>
      {bill.tip_bani > 0 && <div className="order-row"><span>Bacșiș</span><span>{lei(bill.tip_bani)}</span></div>}
      <div className="order-row"><strong>Rest de plată</strong><strong>{lei(bill.due_bani)}</strong></div>
    </div>
  </>
}
