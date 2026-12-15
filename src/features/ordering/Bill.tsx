import { clock, lei, statusLabel, subtotal, type Ticket } from '../orders/model'
import type { GuestSubmission, Order } from './api'
import { OrderLine } from './OrderLine'

const states = {
  pending: 'Așteaptă acceptarea personalului',
  accepted: 'Acceptată',
  rejected: 'Refuzată',
}

function AcceptedItems({ items }: { items: Ticket[] }) {
  return items.map(item => <div key={item.id} className="order-line">
    <OrderLine item={item}/>
    <div className="order-row">
      <span>{item.mine ? 'Produsul tău' : 'Comandă comună'}</span>
      <strong>{statusLabel[item.status]}</strong>
    </div>
  </div>)
}

function Request({ submission, tickets }: { submission: GuestSubmission, tickets: Ticket[] }) {
  const { status, reason, items, created_at, shared, mine } = submission
  const title = shared ? 'Comandă comună' : mine ? 'Comanda ta' : 'Altă comandă'
  return <section className="order-request">
    <div className="order-row">
      <strong>{title} · {lei(subtotal(items))}</strong>
      <span className="order-reference">#{submission.id.slice(0, 8).toUpperCase()} ·{' '}
        <time dateTime={created_at}>{clock.format(new Date(created_at))}</time>
      </span>
    </div>
    <p className="order-state" data-status={status} role="status">{states[status]}</p>
    {status === 'rejected' && <p className="order-reason">{reason}</p>}
    {status !== 'accepted' && <p className="order-excluded">Această comandă nu este inclusă în notă.</p>}
    <div className="order-lines">
      {status === 'accepted' ? <AcceptedItems items={tickets}/> : items.map((item, index) =>
        <div key={index} className="order-line">
          <OrderLine item={item}/>
          {shared && <span>{item.mine ? 'Adăugat de tine' : 'Adăugat de altcineva'}</span>}
        </div>)}
    </div>
  </section>
}

export function Bill({ order }: {order: Order}) {
  const { items, submissions, bill } = order
  if (!items.length && !submissions.length) return <p>Încă nu ai comenzi trimise.</p>
  const byRequest = new Map<string | null, Ticket[]>()
  for (const ticket of items) {
    const lines = byRequest.get(ticket.submission_id) ?? []
    lines.push(ticket)
    byRequest.set(ticket.submission_id, lines)
  }
  const history = [...submissions].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  const own = subtotal(items.filter(item => item.mine))
  return <>
    {history.map(submission => <Request key={submission.id} submission={submission}
      tickets={byRequest.get(submission.id) ?? []}/>)}
    {byRequest.has(null) && <div className="order-lines"><AcceptedItems items={byRequest.get(null)!}/></div>}
    <div className="order-summary">
      <h3 className="order-heading">Nota de plată</h3>
      <div className="order-row"><span>Produsele tale</span><span>{lei(own)}</span></div>
      <div className="order-row"><span>Total comun</span><span>{lei(bill.total_bani)}</span></div>
      <div className="order-row"><span>Achitat</span><span>{lei(bill.paid_bani)}</span></div>
      {bill.tip_bani > 0 && <div className="order-row"><span>Bacșiș</span><span>{lei(bill.tip_bani)}</span></div>}
      <div className="order-row"><strong>Rest de plată</strong><strong>{lei(bill.due_bani)}</strong></div>
    </div>
  </>
}
