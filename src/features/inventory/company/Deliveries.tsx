import { useState } from 'react'
import { ArrowUpRight, ChevronDown, PackageCheck } from 'lucide-react'
import { date, money, qty } from '../model'
import { DeliveryDialog, remaining } from './DeliveryDialog'
import type { DeliveriesProps, Delivery } from './types'
import './deliveries.css'

function isPending(delivery: Delivery) {
  return delivery.lines.some(line => remaining(line) > 0)
}

function summary(delivery: Delivery, complete: boolean) {
  const lines = complete ? delivery.lines : delivery.lines.filter(line => remaining(line) > 0)
  if (lines.length !== 1) return lines.length + ' articole'
  const item = lines[0]
  return qty(complete ? item.received : remaining(item)) + ' ' + item.unit + ' · ' + item.name
}

function Breakdown({ delivery }: { delivery: Delivery }) {
  const names = new Map(delivery.lines.map(line => [line.line, line]))
  return <div className="delivery-breakdown">
    <table aria-label={'Cantități pentru factura ' + delivery.number}>
      <thead><tr><th>Ingredient</th><th>Alocat</th><th>Primit</th><th>Rămas</th></tr></thead>
      <tbody>{delivery.lines.map(line => <tr key={line.line}>
        <th scope="row">{line.name}<small>{money(line.unit_bani)}/{line.unit}</small></th>
        <td>{qty(line.quantity)} {line.unit}</td>
        <td>{qty(line.received)} {line.unit}</td>
        <td>{qty(remaining(line))} {line.unit}</td>
      </tr>)}</tbody>
    </table>
    {delivery.receipts.map((receipt, index) => <small key={index}>
      <time dateTime={receipt.created_at}>{date(receipt.created_at)}</time>
      {' · '}{receipt.lines.map(row => {
        const item = names.get(row.line)
        return item && item.name + ' ' + qty(row.quantity) + ' ' + item.unit
      }).filter(Boolean).join(', ')}
    </small>)}
  </div>
}

function DeliveryRow({ delivery, local, open }: { delivery: Delivery, local: boolean, open?: () => void }) {
  const { number, supplier, venue } = delivery
  const complete = !isPending(delivery)
  return <li className="delivery-row">
    <details>
      <summary>
        <ChevronDown aria-hidden />
        <span>
          <strong>{venue}</strong>
          {local && <small>Locația curentă</small>}
        </span>
        <span className="delivery-amount">
          <small>{complete ? 'Recepționat integral' : delivery.receipts.length ? 'Rămas de primit' : 'De primit'}</small>
          {summary(delivery, complete)}
        </span>
      </summary>
      <Breakdown delivery={delivery} />
    </details>
    {!local && !complete ? <a href={'/servire/' + encodeURIComponent(delivery.slug) + '#stoc?tab=facturi'}>
      Deschide {venue} <ArrowUpRight aria-hidden />
    </a> : open && <button type="button" className="dv-secondary" onClick={open}
      aria-label={'Recepționează marfa din factura ' + number + ' de la ' + supplier}>
      <PackageCheck aria-hidden /> Recepționează
    </button>}
  </li>
}

// A bill stays in the queue until every assigned location has finished receiving it.
function groupByBill(deliveries: Delivery[], slug: string) {
  const groups = new Map<string, Delivery[]>()
  for (const delivery of deliveries) {
    const group = groups.get(delivery.bill_id) ?? []
    if (delivery.slug === slug) group.unshift(delivery)
    else group.push(delivery)
    groups.set(delivery.bill_id, group)
  }
  return [...groups.values()]
}

export function Deliveries({ slug, deliveries, openId, onClose, ...actions }: DeliveriesProps) {
  const [selected, select] = useState<string>()
  const groups = groupByBill(deliveries, slug)
  const pending = groups.filter(group => group.some(isPending))
  const complete = groups.filter(group => !group.some(isPending))
  const current = deliveries.find(delivery => delivery.slug === slug && delivery.id === (selected ?? openId))

  function close() {
    select(undefined)
    onClose()
  }

  function documentRows(group: Delivery[]) {
    const { supplier, number, issued_on, bill_id, message_id } = group[0]
    return <article className="delivery-bill" key={bill_id}>
      <div>
        <h4>{supplier} · Factura {number}</h4>
        <small>{issued_on.split('-').reverse().join('.')}{message_id && ' · Mesaj SPV ' + message_id}</small>
      </div>
      <ul>{group.map(item => <DeliveryRow key={item.id} delivery={item} local={item.slug === slug}
        open={item.slug === slug && isPending(item) ? () => select(item.id) : undefined} />)}</ul>
    </article>
  }

  return <section className="delivery-queue" aria-label="Recepții pe locație">
    <h3>Facturi de recepționat · {pending.length}</h3>
    {pending.length ? pending.map(documentRows) : <small>Nu ai livrări în așteptare.</small>}
    {complete.length > 0 && <details className="delivery-history">
      <summary><ChevronDown aria-hidden /> Facturi recepționate · {complete.length}</summary>
      {complete.map(documentRows)}
    </details>}
    {current && <DeliveryDialog key={current.id} delivery={current} close={close} {...actions} />}
  </section>
}
