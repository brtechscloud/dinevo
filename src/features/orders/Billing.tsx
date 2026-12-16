import { useState } from 'react'
import { Dialog } from '../../shared/ui/Dialog'
import type { Point, Visit, WorkspaceProps } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import { clearCart, visitBill } from './api'
import { clock, lei, methods, statusLabel, type Bill } from './model'
import { PaymentDialog } from './PaymentDialog'
import { FeedStatus, useFeed, useSave } from './useFeed'

function Totals({ bill }: { bill: Bill }) {
  return <section className="dv-surface ord-totals">
    <h2>Nota de plată</h2>
    <dl>
      <div><dt>Produse</dt><dd>{lei(bill.total_bani)}</dd></div>
      <div><dt>Achitat din notă</dt><dd>{lei(bill.paid_bani)}</dd></div>
      <div><dt>Bacșiș separat</dt><dd>{lei(bill.tip_bani)}</dd></div>
      <div><dt>Rest de plată</dt><dd>{lei(bill.due_bani)}</dd></div>
    </dl>
    {bill.payments.length > 0 && <>
      <h3>Încasări</h3>
      <ul className="ord-list">{bill.payments.map(payment => <li className="ord-row" key={payment.id}>
        <span className="ord-detail"><time dateTime={payment.created_at}>{clock.format(new Date(payment.created_at))}</time>
          {' · '}{methods[payment.method]}</span>
        <span className="ord-amount">{lei(payment.amount_bani)}
          {payment.tip_bani > 0 && <small className="ord-detail"> + {lei(payment.tip_bani)} bacșiș</small>}
        </span>
      </li>)}</ul>
    </>}
  </section>
}

type Occupied = Point & { visit: Visit }
type Props = Pick<WorkspaceProps, 'revision' | 'refresh'> & { point: Occupied, canSettle: boolean }

function Check({ point, canSettle, revision, refresh }: Props) {
  const { visit, label, kind } = point
  const { data, error } = useFeed(visitBill, visit.id, revision)
  const [dialog, setDialog] = useState<'pay' | 'cart' | null>(null)
  const [receipt, setReceipt] = useState<{ amount: number, partsLeft: number, previousPaid: number }>()
  const clear = useSave(refresh)
  if (!data) return <FeedStatus error={error} refresh={refresh} />
  const { items, cart_count, bill } = data
  const updating = receipt && bill.paid_bani === receipt.previousPaid
  const partsLeft = receipt && bill.paid_bani === receipt.previousPaid + receipt.amount ? receipt.partsLeft : 0

  return <div className="ord-bill">
    <section className="dv-surface">
      <div className="ord-row">
        <h2>{label}</h2>
        <p className="ord-detail">{visit.party_size === 1 ? 'O persoană' : visit.party_size + ' persoane'} · de la{' '}
          <time dateTime={visit.opened_at}>{clock.format(new Date(visit.opened_at))}</time></p>
      </div>
      {items.length === 0 && <p>Nu există produse acceptate pe notă.</p>}
      {data.pending_count > 0 && <div className="ord-cart">
        <p>Comenzi în așteptare, neincluse în notă · {data.pending_count}</p>
        <a className="back" href="#comenzi">Vezi comenzile de confirmat</a>
      </div>}
      <ul className="ord-list">{items.map(item => <li key={item.id} className="ord-row">
        <div>
          <strong>{item.quantity} × {item.name}</strong>
          {item.modifiers.length > 0 && <p className="ord-detail">{item.modifiers.map(option => option.name).join(' · ')}</p>}
          <p className="ord-detail">{statusLabel[item.status]} · {lei(item.unit_bani)} / buc.</p>
        </div>
        <strong className="ord-amount">{lei(item.quantity * item.unit_bani)}</strong>
      </li>)}</ul>
      {cart_count > 0 && <div className="ord-row ord-cart">
        <p>Produse în coș, neincluse în notă · {cart_count}</p>
        {canSettle && <button className="text-button" onClick={() => setDialog('cart')}>Golește coșul</button>}
      </div>}
    </section>
    <div className="dv-section">
      <Totals bill={bill} />
      {receipt && <p className="ord-success" role="status">Am înregistrat {lei(receipt.amount)} din notă.</p>}
      {!canSettle && <p>Începe tura ca să poți înregistra plăți sau goli coșul.</p>}
      {bill.due_bani > 0 && canSettle && <button className="primary" disabled={!!updating}
        onClick={() => setDialog('pay')}>{updating ? 'Se actualizează nota…' : 'Înregistrează o plată'}</button>}
      {bill.total_bani > 0 && bill.due_bani === 0 && <p className="ord-success">
        {data.pending_count ? 'Produsele acceptate sunt achitate.' : 'Nota este achitată.'}
      </p>}
    </div>
    {dialog === 'pay' && canSettle && <PaymentDialog visitId={visit.id} label={label} due={bill.due_bani}
      room={kind === 'room'} parties={visit.party_size} splitRemaining={partsLeft} refresh={refresh} close={() => setDialog(null)}
      done={(amount, remaining) => {
        setReceipt({ amount, partsLeft: remaining, previousPaid: bill.paid_bani })
        setDialog(null)
      }} />}
    {dialog === 'cart' && canSettle && <Dialog close={() => { if (!clear.busy) setDialog(null) }}>
      <h2 id="dialog-title">Golești coșul de la {label}?</h2>
      <p>Se elimină toate produsele netrimise de toți oaspeții de aici. Comenzile trimise și încasările rămân pe notă.</p>
      {clear.error && <p className="error" role="alert">{clear.error}</p>}
      <div className="dv-tools">
        <button className="dv-secondary" disabled={clear.busy} onClick={() => setDialog(null)}>Renunță</button>
        <button className="primary" disabled={clear.busy || !cart_count}
          onClick={() => clear.save(() => clearCart(visit.id), () => setDialog(null))}>Golește coșul</button>
      </div>
    </Dialog>}
  </div>
}

export function Billing({ board, revision, refresh }: WorkspaceProps) {
  const [selected, setSelected] = useState<string>()
  const occupied = board.points.filter((point): point is Occupied => point.visit !== null)
  if (!occupied.length) return <p className="dv-surface" role="status">Momentan nu sunt puncte de servire ocupate.</p>
  const point = occupied.find(item => item.visit.id === selected) ?? occupied[0]
  const canSettle = can(board, 'billing') && (board.staff_role === 'owner' || board.staff.some(member => member.mine && member.shift_since))
  return <section className="dv-section ord">
    <label className="ord-picker">Punct de servire
      <select value={point.visit.id} onChange={event => setSelected(event.target.value)}>
        {occupied.map(({ visit, label, zone }) =>
          <option value={visit.id} key={visit.id}>{zone && zone + ' · '}{label}</option>)}
      </select>
    </label>
    <Check key={point.visit.id} point={point} canSettle={canSettle} revision={revision} refresh={refresh} />
  </section>
}
