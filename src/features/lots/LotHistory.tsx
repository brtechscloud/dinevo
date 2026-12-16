import { useState } from 'react'
import { Dialog } from '../../shared/ui/Dialog'
import type { LotBalance, LotWorkspace } from '../../shared/api/lots'
import { dateLabel, fefo, lookup, lotName, quantityLabel, timeLabel } from './model'

const movementNames: Record<string, string> = {
  opening: 'Sold inițial', receipt: 'Recepție', supplier_return: 'Retur furnizor',
  dispatch: 'Expediere', receive: 'Primire transfer', reject: 'Refuz transfer', reverse: 'Stornare transfer',
  consumption: 'Consum', loss: 'Pierdere', count: 'Inventar'
}
const origins: Record<string, string> = {
  opening: 'Sold inițial', receipt: 'Recepție', transfer: 'Transfer', count: 'Inventar',
  purchase: 'Achiziție', invoice: 'Factură directă', legacy_transfer: 'Transfer anterior'
}
export function originLabel(origin: string) { return origins[origin] ?? origin }

export function LotHistory({ balance, data, close }: { balance: LotBalance, data: LotWorkspace, close: () => void }) {
  const [allStores, setAllStores] = useState(false)
  const { stores, ingredients } = lookup(data)
  const ingredient = ingredients.get(balance.ingredient_id)
  const splits = data.balances.filter(row => row.lot_id === balance.lot_id && row.ingredient_id === balance.ingredient_id).sort(fefo)
  const remote = data.other_stores.filter(row => row.lot_id === balance.lot_id)
  const movements = data.movements.filter(row => row.lot_id === balance.lot_id && row.ingredient_id === balance.ingredient_id
    && (allStores || row.store_id === balance.store_id)).sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))
  const transit = (data.transit ?? []).filter(row => row.lot_id === balance.lot_id && row.ingredient_id === balance.ingredient_id)
  const unit = ingredient?.unit ?? ''
  return <Dialog close={close}>
    <h2 id="dialog-title">Istoric · {lotName(balance)}</h2>
    <div className="lots-history">
      <p><strong>{ingredient?.name ?? 'Ingredient'}</strong> · {stores.get(balance.store_id) ?? 'Gestiune'}</p>
      <dl className="lots-facts">
        <div><dt>ID lot</dt><dd>#{balance.lot_id.slice(0, 8)}</dd></div>
        <div><dt>Expirare</dt><dd>{dateLabel(balance.expires_on)}</dd></div>
        <div><dt>Recepționat</dt><dd>{dateLabel(balance.received_on)}</dd></div>
        <div><dt>Origine</dt><dd>{originLabel(balance.origin)}</dd></div>
        <div><dt>Furnizor</dt><dd>{balance.supplier || '—'}</dd></div>
        <div><dt>Document</dt><dd>{balance.document?.split(' · ' + balance.supplier)[0] || '—'}</dd></div>
        {data.costs && <div><dt>Cost unitar</dt><dd>{balance.unit_bani == null ? 'Necunoscut' : (balance.unit_bani / 100).toLocaleString('ro-RO', { minimumFractionDigits: 2 }) + ' lei'}</dd></div>}
      </dl>
      {splits.length + remote.length > 1 && <section>
        <h3>Împărțire pe gestiuni</h3>
        <ul className="lots-splits">{splits.map(row => <li key={row.store_id}>
          <span>{stores.get(row.store_id) ?? 'Gestiune'}</span><strong>{quantityLabel(row.quantity)} {unit}</strong>
        </li>)}{remote.map(row => <li key={row.store_id}>
          <span>{row.label}</span><strong>{quantityLabel(row.quantity)} {unit}</strong>
        </li>)}</ul>
      </section>}
      {!!transit.length && <section>
        <h3>În tranzit</h3>
        <ul className="lots-splits">{transit.map((row, i) => <li key={row.ref ?? i}>
          <span>{stores.get(row.store_id) ?? 'Gestiune'} → {row.destination}<small>{timeLabel(row.created_at)}</small></span>
          <strong>{quantityLabel(row.quantity)} {unit}</strong>
        </li>)}</ul>
      </section>}
      <section>
        <div className="lots-history-heading"><h3>Mișcări</h3>
          {splits.length > 1 && <label className="lots-check"><input type="checkbox" checked={allStores}
            onChange={event => setAllStores(event.target.checked)} />Toate gestiunile</label>}
        </div>
        {movements.length ? <ol className="lots-movements">{movements.map((row, i) => <li key={row.recorded_at + ':' + i}>
          <div><strong>{movementNames[row.kind] ?? row.kind}</strong><small>{timeLabel(row.recorded_at)} · {row.actor_name || 'Autor necunoscut'}</small>
            {allStores && <small>{stores.get(row.store_id) ?? 'Gestiune'}</small>}
            {row.reason && <small>{row.reason}</small>}{row.ref && !row.reason.includes(row.ref) && <small>Referință · {row.ref}</small>}
          </div>
          <div className="lots-move-amount"><strong>{row.delta > 0 ? '+' : ''}{quantityLabel(row.delta)} {unit}</strong>
            <small>Sold {quantityLabel(row.balance)} {unit}</small></div>
        </li>)}</ol> : <p>Nu există mișcări înregistrate pentru această selecție.</p>}
      </section>
    </div>
  </Dialog>
}
