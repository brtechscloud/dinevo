import { useEffect, useState } from 'react'
import { confirmDelivery, intake, type Intake } from '../company/api'
import { Deliveries } from '../company/Deliveries'
import { date, money, qty, totalCost, type Receipt } from '../model'
import { Inbox } from '../spv/Inbox'
import { useInbox } from '../spv/useInbox'
import { InvoiceDialog, type ReceiptActions } from './InvoiceDialog'

type Props = ReceiptActions & { receipts: Receipt[], clear: () => void, revision: number }

export function Invoices(props: Props) {
  const { slug, revision } = props
  const [data, setData] = useState<Intake>()
  const [retry, refresh] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    intake(slug, request.signal).then(result => {
      if (request.signal.aborted) return
      setData(result)
      setFailed(false)
    }).catch(() => { if (!request.signal.aborted) setFailed(true) })
    return () => request.abort()
  }, [slug, revision, retry])

  return <>
    {failed && <div role="alert" className="dv-tools">
      <span className="error">Nu am putut actualiza firma și livrările.</span>
      <button className="text-button" onClick={() => refresh(n => n + 1)}>Reîncarcă</button>
    </div>}
    {!data && !failed && <p role="status">Se încarcă facturile…</p>}
    {data && <InvoiceList key={data.company?.cif ?? 'unassigned'} {...props} {...data} />}
  </>
}

function InvoiceList({ receipts, ingredients, slug, clear, saved, createIngredient, company, deliveries }: Props & Intake) {
  const { selection, close, props } = useInbox(slug, ingredients, clear)
  const [current, setCurrent] = useState<string>()
  const delivery = current && deliveries.find(row => row.bill_id === current && row.slug === slug)
  return <>
    <div className="inv-row">
      {company ? <strong>{company.name} · CIF {company.cif}</strong> : <span>Asociază o firmă pentru repartizare și acces la SPV.</span>}
      <a className="text-button" href="/admin">{company ? 'Gestionează firma' : 'Asociază o firmă'}</a>
    </div>
    <Inbox {...props} />
    {selection && <InvoiceDialog ingredients={ingredients} slug={slug} createIngredient={createIngredient}
      venue={props.connection?.venueName} company={company}
      incoming={selection === 'upload' ? undefined : selection}
      allocated={(id, local) => {
        close(true)
        setCurrent(local ? id : undefined)
        saved('Factura a fost repartizată. Fiecare locație confirmă marfa primită.')
      }}
      close={() => close(false)} saved={message => { close(true); saved(message) }} />}
    {company && <Deliveries slug={slug} deliveries={deliveries} ingredients={ingredients}
      openId={delivery ? delivery.id : undefined} onClose={() => setCurrent(undefined)}
      onCreate={createIngredient} onConfirm={async (id, lines, key) => {
        await confirmDelivery(slug, id, lines, key)
        saved('Recepția a fost înregistrată. Stocul și costurile au fost actualizate.')
      }} />}
    {!receipts.length ? !company && <p>Nu ai recepționat încă facturi.</p> :
      <div className="dv-scroll"><table className="dv-table">
        <caption>Facturi recepționate direct la locație · ultimele 100</caption>
        <thead><tr>
          <th>Furnizor</th><th>Factură</th><th>Recepție</th><th>Ingrediente</th><th>Valoare stoc</th>
        </tr></thead>
        <tbody>{receipts.map(receipt => <tr key={receipt.id}>
          <td>{receipt.supplier}</td>
          <td>{receipt.number}<small>{receipt.issued_on.split('-').reverse().join('.')}</small></td>
          <td>{date(receipt.created_at)}</td>
          <td><details>
            <summary>{receipt.lines.length === 1 ? '1 linie' : receipt.lines.length + ' linii'}</summary>
            {receipt.lines.map(line => <div key={line.ingredient_id}>
              {ingredients.get(line.ingredient_id)?.name} · {qty(line.quantity)} {line.unit} × {money(line.unit_bani)}/{line.unit}
            </div>)}
          </details></td>
          <td>{money(totalCost(receipt.lines, ingredients))}</td>
        </tr>)}</tbody>
      </table></div>}
  </>
}
