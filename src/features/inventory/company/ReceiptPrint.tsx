import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import { Dialog } from '../../../shared/ui/Dialog'
import { money, qty } from '../model'
import { receiptDocument } from './api'
import type { ReceiptDocument } from './types'
import './documents.css'

export function ReceiptPrint({ slug, id, close, costs }: { slug: string, id: string, close: () => void, costs: boolean }) {
  const [document, setDocument] = useState<ReceiptDocument>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    setDocument(undefined); setError('')
    receiptDocument(slug, id, request.signal).then(result => {
      if (!request.signal.aborted) setDocument(result)
    }).catch(reason => {
      if (!request.signal.aborted) setError(reason instanceof Error ? reason.message : 'Nota nu a putut fi încărcată.')
    })
    return () => request.abort()
  }, [slug, id, attempt])
  return <Dialog close={close}>
    <h2 id="dialog-title">Notă de recepție</h2>
    {!document && !error && <p role="status">Se încarcă nota…</p>}
    {error && <div role="alert"><p className="error">{error}</p><button className="text-button" onClick={() => retry(n => n + 1)}>Reîncearcă</button></div>}
    {document && <>
      <article className="receipt-print">
        <h3>Notă de recepție · {document.number}</h3>
        <p>Data recepției · {document.received_on.split('-').reverse().join('.')}</p>
        <p>{document.company?.name ?? document.venue}{document.company?.cif && ' · CIF ' + document.company.cif}</p>
        <p>Loc de recepție · {document.venue}</p>
        <p>Furnizor · {document.supplier}{document.supplier_cif && ' · CIF ' + document.supplier_cif}</p>
        <p>Factura {document.invoice_number} · {document.issued_on.split('-').reverse().join('.')}</p>
        <div className="receipt-table"><table>
          <thead><tr><th>Articol</th><th>Cantitate</th><th>Depozit</th><th>Lot / expirare</th>{costs && document.total_bani != null && <th>Preț unitar</th>}</tr></thead>
          <tbody>{document.lines.map(line => <tr key={line.line}>
            <th scope="row">{line.name}</th><td>{qty(line.quantity)} {line.unit}</td>
            <td>{line.store_name ?? 'Depozit neprecizat'}</td>
            <td>{line.lot || '—'}{line.expires_on && ' · ' + line.expires_on.split('-').reverse().join('.')}</td>
            {costs && document.total_bani != null && <td>{typeof line.unit_bani === 'number' ? money(line.unit_bani) : '—'}</td>}
          </tr>)}</tbody>
        </table></div>
        {costs && document.total_bani != null && <p>Total fără TVA · <strong>{money(document.total_bani)}</strong></p>}
        <p className="receipt-signature">Responsabil recepție ____________________</p>
      </article>
      <button type="button" className="primary" onClick={() => window.print()}><Printer aria-hidden />Tipărește nota</button>
    </>}
  </Dialog>
}
