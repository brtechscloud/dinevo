import { useState } from 'react'
import { date, type Data, type Order } from './model'

type Props = {
  data: Data
  busy: boolean
  onReceive?: (orderId: string) => void
  onDocument: (order: Order) => void
  onLink: (purchase: string, delivery: string) => Promise<void>
  onCancel: (purchase: string) => Promise<void>
}

export function OrdersView({ data, busy, onReceive, onDocument, onLink, onCancel }: Props) {
  const [cancel, setCancel] = useState('')
  const linked = new Set(data.orders.map((o) => o.delivery).filter(Boolean))
  return (
    <>
      <h3>Comenzi</h3>
      <p>
        Asociază factura înainte de prima recepție pentru a evita înregistrarea dublă a livrării.
      </p>
      {data.orders.map((o) => {
        const deliveries = data.deliveries.filter(
          (d) =>
            d.linkable &&
            d.supplier.toLowerCase() === o.supplier.toLowerCase() &&
            !linked.has(d.id),
        )
        return (
          <div key={o.id} className="procurement-row">
            <span>
              <strong>{o.supplier}</strong> ·{' '}
              {o.status === 'open'
                ? 'Deschisă'
                : o.status === 'received'
                  ? 'Recepționată'
                  : 'Anulată'}
              <small>
                {o.delivery_date
                  ? 'Livrare ' + date(o.delivery_date + 'T12:00:00')
                  : date(o.created_at)}
                {' · '}
                {o.lines.length} {o.lines.length === 1 ? 'linie' : 'linii'}
              </small>
              {o.delivery && <small>Asociată unei facturi. Recepția se face în Facturi.</small>}
            </span>
            {o.status === 'open' && !o.delivery && onReceive && (
              <button type="button" onClick={() => onReceive(o.id)}>
                Recepționează
              </button>
            )}
            <button type="button" onClick={() => onDocument(o)}>
              Document
            </button>
            {o.status === 'open' && o.delivery_date && !o.delivery && deliveries.length > 0 && (
              <label>
                Asociază factura
                <select
                  value=""
                  disabled={busy}
                  onChange={(e) => void onLink(o.id, e.target.value)}
                >
                  <option value="">Alege livrarea</option>
                  {deliveries.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.number}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {o.status === 'open' &&
              (cancel === o.id ? (
                <div>
                  <p>
                    Confirmă anularea comenzii. Cantitatea nu va mai fi inclusă în soldul așteptat.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void onCancel(o.id).then(() => setCancel(''))
                    }}
                  >
                    Confirmă anularea
                  </button>{' '}
                  <button type="button" onClick={() => setCancel('')}>
                    Renunță
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setCancel(o.id)}>
                  Anulează comanda
                </button>
              ))}
          </div>
        )
      })}
    </>
  )
}
