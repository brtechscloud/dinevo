import { useState } from 'react'
import { Check } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import type { WorkspaceProps } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import { decide, pendingOrders } from './api'
import { clock, lei, stations, subtotal, type SubmittedItem, type Submission } from './model'
import { FeedStatus, useFeed, useSave } from './useFeed'

function Product({ item }: {item: SubmittedItem}) {
  return <li className="ord-request-line">
    <div className="ord-row">
      <strong>{item.quantity} × {item.name}</strong>
      <strong>{lei(item.quantity * item.unit_bani)}</strong>
    </div>
    <p className="ord-detail">{stations[item.station]} · {lei(item.unit_bani)} / buc.</p>
    {item.modifiers.map(option => <p key={option.id}>
      {option.name}{option.price_bani > 0 && ' (+' + lei(option.price_bani) + ' / buc.)'}
    </p>)}
    {item.note && <p className="ord-note">{item.note}</p>}
  </li>
}

type Props = {
  order: Submission
  working: boolean
  refresh: () => void
  done: (label: string, accepted: boolean) => void
}

function Request({ order, working, refresh, done }: Props) {
  const [rejecting, reject] = useState(false)
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const { busy, error, save, clearError } = useSave(refresh)
  const locked = busy || submitted
  const number = '#' + order.id.slice(0, 8).toUpperCase()
  function showRefusal(open: boolean) {
    if (locked) return
    clearError()
    reject(open)
  }

  function choose(accept: boolean) {
    if (locked || !working || (!accept && !reason.trim())) return
    void save(() => decide(order.id, accept, accept ? '' : reason.trim()), () => {
      reject(false)
      setSubmitted(true)
      done(order.point_label + ' · ' + number, accept)
    })
  }

  return <article className="dv-surface ord-ticket">
    <header className="ord-row">
      <h2>{order.point_label}</h2>
      <span className="ord-detail">{order.shared ? 'Comandă comună' : 'Comandă'} {number} ·{' '}
        <time dateTime={order.created_at}>{clock.format(new Date(order.created_at))}</time>
      </span>
    </header>
    <ul className="ord-list">{order.items.map((item, index) => <Product key={index} item={item} />)}</ul>
    <div className="ord-row ord-request-total">
      <strong>Total</strong><strong>{lei(subtotal(order.items))}</strong>
    </div>
    {working && <div className="dv-tools">
      <button className="primary" disabled={locked} onClick={() => choose(true)}>
        <Check aria-hidden />{locked && !rejecting ? 'Se actualizează…' : 'Acceptă comanda'}
      </button>
      <button className="dv-secondary" disabled={locked} onClick={() => showRefusal(true)}>Refuză</button>
    </div>}
    {error && !rejecting && <p className="error" role="alert">{error}</p>}
    {working && rejecting && <Dialog close={() => showRefusal(false)}>
      <h2 id="dialog-title">Refuză comanda {number}</h2>
      <p>{order.point_label} · {lei(subtotal(order.items))}. Clientul va vedea motivul. Produsele rămân în afara notei.</p>
      <form className="edit-form" onSubmit={event => { event.preventDefault(); choose(false) }}>
        <label>Motivul refuzului
          <textarea rows={3} value={reason} onChange={event => setReason(event.target.value)} disabled={locked}
            required maxLength={200} placeholder="De exemplu, laptele de ovăz s-a terminat." />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dv-tools">
          <button className="primary ord-refuse" disabled={locked || !reason.trim()}>
            {locked ? 'Se trimite…' : 'Confirmă refuzul'}
          </button>
          <button type="button" className="back" disabled={locked} onClick={() => showRefusal(false)}>Renunță</button>
        </div>
      </form>
    </Dialog>}
  </article>
}

export function OrderRequests({ slug, board, revision, refresh }: WorkspaceProps) {
  const { data, error } = useFeed(pendingOrders, slug, revision)
  const [result, setResult] = useState<{ label: string, accepted: boolean }>()
  const working = can(board, 'service') && (board.staff_role === 'owner' || board.staff.some(member => member.mine && member.shift_since))
  return <section className="dv-section ord" aria-label="Comenzi de confirmat">
    {working ? <p>La acceptare, produsele intră în pregătire și pe nota de plată. Stocul scade conform rețetelor.</p>
      : <p><a href="#echipa">Începe tura</a> pentru a accepta sau refuza comenzi.</p>}
    {result && <p className="ord-success" role="status">{result.label} · {result.accepted ?
      <>Comandă acceptată. <a href="#bucatarie">Vezi produsele de pregătit</a></> : 'Comandă refuzată.'}</p>}
    {!data ? <FeedStatus error={error} refresh={refresh} /> : !data.length
      ? <p className="dv-surface" role="status">Nu există comenzi de confirmat.</p>
      : <div className="ord-grid">{data.map(order => <Request key={order.id} order={order} working={working}
          refresh={refresh} done={(label, accepted) => setResult({ label, accepted })} />)}</div>}
  </section>
}
