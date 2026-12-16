import { useEffect, useState } from 'react'
import { intake, type Intake } from '../company/api'
import { Deliveries } from '../company/Deliveries'
import { date, money, qty, totalCost, type Receipt } from '../model'
import { Inbox } from '../spv/Inbox'
import { useInbox } from '../spv/useInbox'
import { InvoiceDialog, type ReceiptActions } from './InvoiceDialog'

type Props = ReceiptActions & {
  receipts: Receipt[], clear: () => void, revision: number,
  owner: boolean, canReceive: boolean, canViewCosts: boolean
}

export function Invoices(props: Props) {
  const { slug, revision } = props
  const [data, setData] = useState<Intake>()
  const [retry, refresh] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    intake(slug, request.signal).then(result => {
      if (request.signal.aborted) return
      setData(result); setFailed(false)
    }).catch(() => { if (!request.signal.aborted) setFailed(true) })
    return () => request.abort()
  }, [slug, revision, retry])
  return <>
    {failed && <div role="alert" className="dv-tools">
      <span className="error">Nu am putut actualiza firma și livrările.</span>
      <button className="text-button" onClick={() => refresh(n => n + 1)}>Reîncarcă</button>
    </div>}
    {!data && !failed && <p role="status">Se încarcă facturile…</p>}
    {data && <InvoiceList key={slug + ':' + (data.company?.cif ?? '')} {...props} {...data} />}
  </>
}

function InvoiceList({ receipts, ingredients, slug, clear, saved, createIngredient, company, deliveries,
  permissions, owner, canReceive, canViewCosts }: Props & Intake) {
  const { selection, close, props } = useInbox(slug, ingredients, clear, owner && permissions.supply)
  const [current, setCurrent] = useState<string>()
  const [lookupError, setLookupError] = useState('')
  const supply = owner && permissions.supply
  function openExisting(id: string) { close(false); setLookupError(''); setCurrent(id) }
  return <>
    {supply && <>
      <div className="inv-row">
        {company ? <strong>{company.name} · CIF {company.cif}</strong> : <span>Asociază o firmă pentru repartizare și acces la SPV.</span>}
        <a className="text-button" href="/admin">{company ? 'Gestionează firma' : 'Asociază o firmă'}</a>
      </div>
      <Inbox {...props} onOpen={message => {
        const ids = [...new Set(deliveries.filter(item => item.number === message.receipt?.invoice_number
          && (!message.supplierCif || item.supplier_cif === message.supplierCif)).map(item => item.bill_id))]
        if (ids.length === 1) openExisting(ids[0])
        else setLookupError('Factura nu poate fi identificată univoc în lista curentă. Verifică numărul și furnizorul în recepții.')
      }} />
      {lookupError && <p className="error" role="alert">{lookupError}</p>}
    </>}
    {supply && selection && <InvoiceDialog ingredients={ingredients} slug={slug} createIngredient={createIngredient}
      venue={props.connection?.venueName} company={company} deliveries={deliveries}
      incoming={selection === 'upload' ? undefined : selection} openExisting={openExisting}
      allocated={id => {
        close(true); setCurrent(id)
        saved('Factura a fost repartizată. Fiecare locație confirmă marfa primită.')
      }}
      close={() => close(false)} saved={message => { close(true); saved(message) }} />}
    {company && <Deliveries {...{ slug, deliveries, ingredients, owner, canReceive, canViewCosts, permissions }}
      locations={company.locations} openId={current} onClose={() => setCurrent(undefined)}
      onCreate={createIngredient} onSaved={saved} />}
    {owner && !!receipts.length && <div className="dv-scroll"><table className="dv-table">
      <caption>Facturi recepționate direct la locație · ultimele 100</caption>
      <thead><tr><th>Furnizor</th><th>Factură</th><th>Recepție</th><th>Ingrediente</th>
        {canViewCosts && <th>Valoare stoc</th>}</tr></thead>
      <tbody>{receipts.map(receipt => <tr key={receipt.id}>
        <td>{receipt.supplier}</td>
        <td>{receipt.number}<small>{receipt.issued_on.split('-').reverse().join('.')}</small></td>
        <td>{date(receipt.created_at)}</td>
        <td><details><summary>{receipt.lines.length === 1 ? '1 linie' : receipt.lines.length + ' linii'}</summary>
          {receipt.lines.map(line => <div key={line.ingredient_id}>{ingredients.get(line.ingredient_id)?.name ?? 'Ingredient'} · {qty(line.quantity)} {line.unit}
            {canViewCosts && ' × ' + money(line.unit_bani) + '/' + line.unit}</div>)}
        </details></td>
        {canViewCosts && <td>{money(totalCost(receipt.lines, ingredients))}</td>}
      </tr>)}</tbody>
    </table></div>}
    {!company && !receipts.length && <p>Nu ai recepționat încă facturi.</p>}
  </>
}
