import { useState } from 'react'
import type { WorkspaceProps } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import { advance, kitchenOrders } from './api'
import { clock, stations, statusLabel, type Ticket } from './model'
import { FeedStatus, useFeed, useSave } from './useFeed'

const nextStep = {
  queued: { status: 'preparing', action: 'Începe pregătirea' },
  preparing: { status: 'ready', action: 'Marchează ca gata' },
  ready: { status: 'served', action: 'Marchează ca servit' },
  served: null,
} as const

function ticketsByOrder(items: Ticket[], station: string, filter: string) {
  const grouped = new Map<string, Ticket[]>()
  for (const item of items) {
    if (station && station !== item.station) continue
    if (filter ? filter !== item.status : item.status === 'served') continue
    const key = item.submission_id ?? item.order_id
    const lines = grouped.get(key) ?? []
    lines.push(item)
    grouped.set(key, lines)
  }
  return [...grouped.values()].sort((a, b) => Date.parse(a[0].created_at) - Date.parse(b[0].created_at))
}

function KitchenLine({ item, refresh, working }: { item: Ticket, refresh: () => void, working: boolean }) {
  const { busy, error, save } = useSave(refresh)
  const [submitted, setSubmitted] = useState(false)
  const next = nextStep[item.status]
  return <li className="ord-line">
    <div>
      <strong>{item.quantity} × {item.name}</strong>
      {!!item.modifiers.length && <p>{item.modifiers.map(option => option.name).join(' · ')}</p>}
      {item.note && <p className="ord-note">{item.note}</p>}
    </div>
    <div className="ord-row">
      <p className="ord-detail">{stations[item.station]} · <strong className={'ord-' + item.status}>
        {statusLabel[item.status]}</strong>{item.status === 'ready' && item.ready_at &&
          <> de la <time dateTime={item.ready_at}>{clock.format(new Date(item.ready_at))}</time></>}</p>
      {next && working && <button className={item.status === 'queued' ? 'primary' : 'dv-secondary'}
        aria-label={next.action + ' · ' + item.name + ' · ' + item.point_label}
        disabled={busy || submitted}
        onClick={() => save(() => advance(item.id, next.status), () => setSubmitted(true))}>
        {busy || submitted ? 'Se actualizează…' : next.action}
      </button>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </li>
}

export function Kitchen({ slug, revision, refresh, board }: WorkspaceProps) {
  const inShift = board.staff_role === 'owner' || board.staff.some(member => member.mine && member.shift_since)
  const { data, error } = useFeed(kitchenOrders, slug, revision)
  const [station, setStation] = useState('')
  const [filter, setFilter] = useState('')
  const tickets = ticketsByOrder(data ?? [], station, filter)
  return <section className="dv-section ord" aria-label="Comenzi pe stații">
    {!inShift && <p>Începe tura din <a href="#echipa">Echipă</a> pentru a actualiza comenzile.</p>}
    {can(board, 'service') && board.pending_orders > 0 && <p><a className="back" href="#comenzi">Comenzi de confirmat · {board.pending_orders}</a></p>}
    <div className="dv-tools">
      <label>Stație
        <select value={station} onChange={event => setStation(event.target.value)}>
          <option value="">Toate stațiile</option>
          {Object.entries(stations).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>Produse
        <select value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="">De pregătit și servit</option>
          {Object.entries(statusLabel).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
    </div>
    {!data ? <FeedStatus error={error} refresh={refresh} /> : !tickets.length
      ? <p className="dv-surface" role="status">{filter || station
        ? 'Niciun produs pentru selecția curentă.' : 'Nicio comandă activă. Comenzile acceptate apar aici automat.'}</p>
      : <div className="ord-grid">{tickets.map(lines => {
        const order = lines[0]
        const key = order.submission_id ?? order.order_id
        return <article className="dv-surface ord-ticket" key={key}>
          <header className="ord-row">
            <h2>{order.point_label}</h2>
            <span className="ord-detail">Comanda #{key.slice(0, 8).toUpperCase()} ·{' '}
              <time dateTime={order.created_at}>{clock.format(new Date(order.created_at))}</time>
            </span>
          </header>
          <ul className="ord-list">{lines.map(item =>
            <KitchenLine key={item.id + item.status} item={item} refresh={refresh}
              working={inShift && can(board, item.status === 'ready' ? 'service' : item.station)} />)}</ul>
        </article>
      })}</div>}
  </section>
}
