import { ClipboardPaste, FileUp } from 'lucide-react'
import { date, money, qty, totalCost, type IngredientIndex, type InvoiceSource, type Receipt } from '../model'

type Props = {
  receipts: Receipt[]
  ingredients: IngredientIndex
  upload: (source: InvoiceSource) => void
}

export function Invoices({ receipts, ingredients, upload }: Props) {
  return <>
    <div className="inv-row">
      <p>Recepție din CSV sau XML e-Factura. Verifică liniile înainte de a actualiza stocul.</p>
      <div className="dv-tools">
        <button className="primary" onClick={() => upload('file')}><FileUp aria-hidden /> Încarcă factura</button>
        <button className="dv-secondary" onClick={() => upload('paste')}><ClipboardPaste aria-hidden /> Lipește CSV</button>
      </div>
    </div>
    {!receipts.length ? <p>Nu ai recepționat încă facturi.</p> :
      <div className="dv-scroll"><table className="dv-table">
        <caption>Ultimele 100 de facturi recepționate</caption>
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
