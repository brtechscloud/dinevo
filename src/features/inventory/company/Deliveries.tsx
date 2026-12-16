import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, FileText, PackageCheck } from 'lucide-react'
import { date, money, qty } from '../model'
import { ActionDialog, type Action } from './ActionDialog'
import { DeliveryDialog, remaining } from './DeliveryDialog'
import { ReceiptPrint } from './ReceiptPrint'
import type { BillPart, BillReceipt, Branch, DeliveriesProps, Delivery } from './types'
import './deliveries.css'

function isPending(delivery: Delivery) { return delivery.lines.some(line => remaining(line) > 0) }

function summary(delivery: Delivery) {
  const lines = delivery.lines.filter(line => remaining(line) > 0)
  if (lines.length !== 1) return lines.length + ' articole'
  const item = lines[0]
  return qty(remaining(item)) + ' ' + item.unit + ' · ' + item.name
}

function Breakdown({ delivery, costs, locations }: { delivery: Delivery, costs: boolean, locations: Branch[] }) {
  const names = new Map(delivery.lines.map(line => [line.line, line]))
  const place = (slug: string) => locations.find(item => item.slug === slug)?.name ?? 'Altă locație'
  function quantities(lines: BillPart[]) {
    return lines.map(part => {
      const item = names.get(part.line)
      return (item?.name ?? 'Articol') + ' · ' + qty(part.quantity) + ' ' + (item?.unit ?? '')
    }).join(', ')
  }
  return <div className="delivery-breakdown">
    <table aria-label={'Cantități pentru factura ' + delivery.number}>
      <thead><tr><th>Articol</th><th>Alocat</th><th>Primit</th><th>Închis</th><th>Rămas</th></tr></thead>
      <tbody>{delivery.lines.map(line => <tr key={line.line}>
        <th scope="row">{line.name}{costs && typeof line.unit_bani === 'number' && <small>{money(line.unit_bani)}/{line.unit}</small>}</th>
        <td>{qty(line.quantity)} {line.unit}</td><td>{qty(line.received)} {line.unit}</td>
        <td>{qty(line.closed ?? 0)} {line.unit}</td><td>{qty(remaining(line))} {line.unit}</td>
      </tr>)}</tbody>
    </table>
    {(delivery.resolutions ?? []).map(row => <small key={row.id}>{date(row.created_at)} · {row.lines.map(part =>
      (names.get(part.line)?.name ?? 'Articol') + ' ' + qty(part.quantity) + ' · ' +
      ({ missing: 'Lipsă', damaged: 'Deteriorat', refused: 'Refuzat', closed: 'Diferență închisă' }[part.kind]) + ' · ' + part.reason
    ).join('; ')}</small>)}
    {delivery.transfers?.map(row => <small key={row.id}>
      {date(row.created_at)} · {place(row.from_slug)} → {place(row.to_slug)} · {quantities(row.lines)} · {row.reason}
    </small>)}
    {delivery.returns?.map(row => <small key={row.id}>
      {date(row.created_at)} · Retur din NIR {delivery.receipts.find(r => r.id === row.receipt_id)?.number} · {quantities(row.lines)} · {row.reason}
    </small>)}
  </div>
}

type Modal = { type: 'receive', delivery: Delivery } | { type: 'print', receipt: BillReceipt, delivery: Delivery }
  | { type: 'action', action: Action, receipt?: BillReceipt, delivery: Delivery }

export function Deliveries({ slug, deliveries, openId, onClose, ingredients, onCreate, locations, owner, canReceive,
  canViewCosts, permissions, onSaved }: DeliveriesProps) {
  const [modal, setModal] = useState<Modal>()
  const target = useRef<HTMLElement | null>(null)
  const groups = new Map<string, Delivery[]>()
  for (const delivery of deliveries) {
    const group = groups.get(delivery.bill_id) ?? []
    if (delivery.slug === slug) group.unshift(delivery)
    else group.push(delivery)
    groups.set(delivery.bill_id, group)
  }
  const bills = [...groups.values()]
  const pending = bills.filter(group => group.some(isPending))
  const complete = bills.filter(group => !group.some(isPending))
  const focusBill = openId ? deliveries.find(d => d.id === openId || d.bill_id === openId)?.bill_id : undefined
  useEffect(() => {
    if (focusBill) target.current?.scrollIntoView({ block: 'nearest' })
  }, [focusBill])

  function close() { setModal(undefined); onClose() }
  function showAction(delivery: Delivery, action: Action, receipt?: BillReceipt) { setModal({ type: 'action', delivery, action, receipt }) }
  function row(delivery: Delivery) {
    const local = delivery.slug === slug
    const complete = !isPending(delivery)
    return <li className="delivery-row" key={delivery.id}>
      <details open={focusBill === delivery.bill_id && local || undefined}>
        <summary><ChevronDown aria-hidden /><span><strong>{delivery.venue}</strong>{local && <small>Locația curentă</small>}</span>
          <span className="delivery-amount"><small>{complete ? 'Închis' : 'Rămas de primit'}</small>{complete ? 'Finalizat' : summary(delivery)}</span>
        </summary>
        <Breakdown delivery={delivery} locations={locations} costs={canViewCosts && permissions.costs} />
        {local && !!delivery.receipts.length && <div className="delivery-receipts">
          <h4>Note de recepție</h4>
          {delivery.receipts.map(receipt => <div key={receipt.id} className="delivery-receipt">
            <span>NIR {receipt.number} · {receipt.received_on?.split('-').reverse().join('.') || date(receipt.created_at)}</span>
            <button type="button" className="text-button" onClick={() => setModal({ type: 'print', delivery, receipt })}><FileText aria-hidden />Vezi nota</button>
            {canReceive && permissions.receive && receipt.lines.some(line => line.quantity > (line.returned ?? 0)) &&
              <button type="button" className="text-button" onClick={() => showAction(delivery, 'return', receipt)}>Retur</button>}
            {receipt.lines.some(line => (line.returned ?? 0) > 0) && <small>Retur înregistrat</small>}
          </div>)}
        </div>}
      </details>
      {!local && !complete && owner ? <a href={'/servire/' + encodeURIComponent(delivery.slug) + '#stoc?tab=facturi'}>
        Deschide {delivery.venue} <ArrowUpRight aria-hidden />
      </a> : <div className="delivery-actions">
        {local && !complete && canReceive && permissions.receive && <button type="button" className="dv-secondary"
          onClick={() => setModal({ type: 'receive', delivery })} aria-label={'Recepționează factura ' + delivery.number}>
          <PackageCheck aria-hidden />Recepționează
        </button>}
        {local && !complete && permissions.receive && canReceive && <>
          <button type="button" className="text-button" onClick={() => showAction(delivery, 'resolve')}>Diferență</button>
          <button type="button" className="text-button" onClick={() => showAction(delivery, 'close')}>Închide restul</button>
        </>}
        {local && !complete && permissions.transfer && locations.some(place => place.slug !== slug) && <button type="button" className="text-button"
          onClick={() => showAction(delivery, 'move')}>Transferă restul</button>}
        {local && owner && permissions.finance && <button type="button" className="text-button"
          onClick={() => showAction(delivery, 'storno')}>Storno</button>}
      </div>}
    </li>
  }
  function bill(group: Delivery[]) {
    const { supplier, number, issued_on, bill_id, message_id } = group[0]
    return <article className="delivery-bill" key={bill_id} ref={bill_id === focusBill ? target : undefined}>
      <div><h4>{supplier} · Factura {number}</h4>
        <small>{issued_on.split('-').reverse().join('.')}{message_id && ' · Mesaj SPV ' + message_id}</small>
      </div>
      <ul>{group.map(row)}</ul>
      {owner && permissions.finance && (group[0].storno ?? []).map((record, index) => <small key={index}>
        Storno {record.reference} · {money(record.amount_bani)} · {date(record.created_at)}
      </small>)}
    </article>
  }

  return <section className="delivery-queue" aria-label="Recepții pe locație">
    <h3>Facturi de recepționat · {pending.length}</h3>
    {pending.length ? pending.map(bill) : <small>Nu ai livrări în așteptare.</small>}
    {complete.length > 0 && <details className="delivery-history" open={!!focusBill && complete.some(group => group[0].bill_id === focusBill) || undefined}>
      <summary><ChevronDown aria-hidden /> Facturi încheiate · {complete.length}</summary>{complete.map(bill)}
    </details>}
    {modal?.type === 'receive' && <DeliveryDialog key={modal.delivery.id} {...{ slug, ingredients, onCreate, owner, onSaved }}
      canViewCosts={canViewCosts && permissions.costs} delivery={deliveries.find(d => d.id === modal.delivery.id) ?? modal.delivery} close={close} />}
    {modal?.type === 'print' && <ReceiptPrint slug={slug} id={modal.receipt.id} close={close} costs={canViewCosts && permissions.costs} />}
    {modal?.type === 'action' && <ActionDialog {...{ slug, locations, ingredients }} delivery={deliveries.find(d => d.id === modal.delivery.id) ?? modal.delivery}
      action={modal.action} receipt={modal.receipt} close={close} saved={onSaved} />}
  </section>
}
