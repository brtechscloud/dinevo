import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ClipboardList, History, PackageMinus, RefreshCw } from 'lucide-react'
import { lotWorkspace, type LotBalance, type LotWorkspace } from '../../shared/api/lots'
import { LotLossDialog, StocktakeDialog } from '../stocktaking'
import { LotHistory, originLabel } from './LotHistory'
import { dateLabel, daysUntil, fefo, lookup, lotName, normalize, quantityLabel, statusLabels, statusOf, type LotStatus } from './model'
import './lots.css'

type Props = { slug: string, revision: number, refresh: () => void }
type Selection = { type: 'history' | 'stocktake' | 'loss', store: string, ingredient: string, lot: string }
type Filter = 'all' | 'alerts' | LotStatus
const filters: Record<Filter, string> = {
  all: 'Toate', alerts: 'Alerte de expirare', expired: 'Expirate', soon: 'Expiră în 2 zile',
  valid: 'În termen', undated: 'Dată necunoscută', empty: 'Fără stoc'
}

function statusText(row: LotBalance, today: string) {
  const status = statusOf(row, today)
  if (status === 'soon' && row.expires_on) {
    const days = daysUntil(row.expires_on, today)
    return days === 0 ? 'Expiră azi' : days === 1 ? 'Expiră mâine' : 'Expiră în 2 zile'
  }
  return statusLabels[status]
}

function keyOf(row: LotBalance) { return [row.store_id, row.ingredient_id, row.lot_id].join(':') }

export function Lots(props: Props) {
  return <LotsPanel key={props.slug} {...props} />
}

function LotsPanel({ slug, revision, refresh }: Props) {
  const [data, setData] = useState<LotWorkspace>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [store, setStore] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [until, setUntil] = useState('')
  const [includeEmpty, setIncludeEmpty] = useState(false)
  const [selection, select] = useState<Selection>()
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const request = new AbortController()
    setError('')
    lotWorkspace(slug, request.signal).then(result => {
      if (!request.signal.aborted) setData(result)
    }).catch(reason => {
      if (!request.signal.aborted) setError(reason instanceof Error ? reason.message : 'Loturile nu au putut fi încărcate.')
    })
    return () => request.abort()
  }, [slug, revision, attempt])

  useEffect(() => {
    if (!data) return
    const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' })
    function checkDay() {
      if (document.visibilityState === 'visible' && calendar.format(new Date()) !== data?.today) retry(n => n + 1)
    }
    const timer = window.setInterval(checkDay, 60000)
    document.addEventListener('visibilitychange', checkDay)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', checkDay) }
  }, [data])

  const maps = useMemo(() => data ? lookup(data) : undefined, [data])
  const scoped = (data?.balances ?? []).filter(row => !store || row.store_id === store)
  const alerts = data ? new Set(scoped.filter(row => ['expired', 'soon'].includes(statusOf(row, data.today)))
    .map(row => row.ingredient_id + ':' + row.lot_id)).size : 0
  const query = normalize(search)
  const visible = data && maps ? scoped.filter(row => {
    const status = statusOf(row, data.today)
    if (until && (!row.expires_on || row.expires_on > until)) return false
    if (status === 'empty' && !includeEmpty && filter !== 'empty') return false
    if (filter === 'alerts' ? status !== 'expired' && status !== 'soon' : filter !== 'all' && status !== filter) return false
    return !query || normalize([maps.ingredients.get(row.ingredient_id)?.name, maps.stores.get(row.store_id),
      row.lot_code, '#' + row.lot_id, row.document, row.supplier].filter(Boolean).join(' ')).includes(query)
  }).sort((a, b) => fefo(a, b) ||
    (maps.ingredients.get(a.ingredient_id)?.name ?? '').localeCompare(maps.ingredients.get(b.ingredient_id)?.name ?? '', 'ro')
    || (maps.stores.get(a.store_id) ?? '').localeCompare(maps.stores.get(b.store_id) ?? '', 'ro')) : []
  const selected = selection && data?.balances.find(row => row.store_id === selection.store
    && row.ingredient_id === selection.ingredient && row.lot_id === selection.lot)
  function open(type: Selection['type'], row: LotBalance) {
    select({ type, store: row.store_id, ingredient: row.ingredient_id, lot: row.lot_id })
  }
  function saved() {
    select(undefined); setNotice('Operațiunea a fost înregistrată.'); retry(n => n + 1); refresh()
  }
  function reset() { setUntil(''); setSearch(''); setStore(''); setFilter('all'); setIncludeEmpty(false) }

  return <section className="lots-panel dv-section" aria-label="Loturi și expirări">
    <div className="lots-heading"><div><h2>Loturi și expirări</h2><p>Stoc pe gestiuni, în ordinea expirării.</p></div>
      <button className="dv-secondary" type="button" onClick={() => retry(n => n + 1)}><RefreshCw aria-hidden />Actualizează</button>
    </div>
    {notice && <p className="inv-saved" role="status">{notice}</p>}
    {error && <div role="alert" className="lots-error"><span>{error}</span><button className="text-button" onClick={() => retry(n => n + 1)}>Reîncearcă</button></div>}
    {!data && !error && <p role="status">Se încarcă loturile…</p>}
    {data && maps && <>
      <button type="button" className="lots-alert" data-active={filter === 'alerts'} onClick={() => {
        setUntil('')
        setSearch('')
        setFilter(filter === 'alerts' ? 'all' : 'alerts')
      }}
        aria-pressed={filter === 'alerts'}>
        <AlertTriangle aria-hidden /><span><strong>{alerts} {alerts === 1 ? 'lot cu alertă' : 'loturi cu alertă'}</strong>
          <small>Expirate sau cu termen în următoarele 2 zile</small></span>
      </button>
      <div className="lots-filters">
        <label>Caută lot sau ingredient<input type="search" value={search} placeholder="Cod, furnizor, document"
          onChange={event => setSearch(event.target.value)} /></label>
        <label>Gestiune<select value={store} onChange={event => setStore(event.target.value)}>
          <option value="">Toate gestiunile</option>{data.stores.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label>Termen<select value={filter} onChange={event => setFilter(event.target.value as Filter)}>
          {Object.entries(filters).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select></label>
        <label>Expiră până la<input type="date" value={until} onChange={event => setUntil(event.target.value)} /></label>
      </div>
      <label className="lots-check"><input type="checkbox" checked={includeEmpty || filter === 'empty'}
        disabled={filter === 'empty'} onChange={event => setIncludeEmpty(event.target.checked)} />Include loturile fără stoc</label>
      <p className="lots-count" role="status">{visible.length} {visible.length === 1 ? 'rând' : 'rânduri'} · Loturile sunt utilizabile inclusiv în ziua expirării.</p>
      {visible.length ? <ul className="lots-list">{visible.map(row => {
        const ingredient = maps.ingredients.get(row.ingredient_id)
        const status = statusOf(row, data.today)
        return <li className="lots-row" key={keyOf(row)}>
          <div className="lots-identity"><strong>{ingredient?.name ?? 'Ingredient'}</strong>
            <small>{lotName(row)} · {maps.stores.get(row.store_id) ?? 'Gestiune'}</small>
            <small>{originLabel(row.origin)}{row.document && ' · ' + row.document}{row.supplier && !row.document?.includes(row.supplier) && ' · ' + row.supplier}</small>
          </div>
          <div className="lots-quantity"><strong>{quantityLabel(row.quantity)} {ingredient?.unit ?? ''}</strong>
            <small>Expirare · {dateLabel(row.expires_on)}</small>
          </div>
          <span className="lots-status" data-status={status}>{statusText(row, data.today)}</span>
          <div className="lots-actions">
            <button type="button" className="text-button" onClick={() => open('history', row)}><History aria-hidden />Istoric</button>
            {data.permissions?.stock && <button type="button" className="text-button" disabled={!!error}
              onClick={() => open('stocktake', row)}><ClipboardList aria-hidden />Inventar</button>}
            {data.permissions?.loss && row.quantity > 0 && <button type="button" className="text-button" disabled={!!error}
              onClick={() => open('loss', row)}><PackageMinus aria-hidden />Pierdere</button>}
          </div>
        </li>
      })}</ul> : <div className="lots-empty"><p>Nu există loturi pentru selecția curentă.</p>
        <button className="text-button" onClick={reset}>Resetează filtrele</button></div>}
      {!!(data.transit ?? []).filter(row => !store || row.store_id === store).length && <section className="lots-transit">
        <h3>Loturi în tranzit</h3>
        <ul className="lots-splits">{(data.transit ?? []).filter(row => !store || row.store_id === store).map((row, i) => {
          const ingredient = maps.ingredients.get(row.ingredient_id)
          const lot = data.balances.find(b => b.lot_id === row.lot_id)
          return <li key={row.lot_id + ':' + (row.ref ?? i)}><span><strong>{ingredient?.name ?? 'Ingredient'} · {lot ? lotName(lot) : 'Lot'}</strong>
            <small>{maps.stores.get(row.store_id) ?? 'Gestiune'} → {row.destination} · {dateLabel(row.created_at)}</small></span>
            <strong>{quantityLabel(row.quantity)} {ingredient?.unit ?? ''}</strong></li>
        })}</ul>
      </section>}
      {selected && selection?.type === 'history' && <LotHistory balance={selected} data={data} close={() => select(undefined)} />}
      {selected && selection?.type === 'stocktake' && <StocktakeDialog slug={slug} storeId={selected.store_id}
        lotId={selected.lot_id} ingredientId={selected.ingredient_id} close={() => select(undefined)} saved={saved} />}
      {selected && selection?.type === 'loss' && <LotLossDialog slug={slug} storeId={selected.store_id}
        lotId={selected.lot_id} ingredientId={selected.ingredient_id} close={() => select(undefined)} saved={saved} />}
    </>}
  </section>
}
