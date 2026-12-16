import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { newId } from '../../shared/id'
import type { LotWorkspace } from '../../shared/api/lots'
import { IconButton } from '../../shared/ui/IconButton'
import type { CountLine } from './api'
import { delta, lotName, parseQuantity, PostingDialog, quantity } from './PostingDialog'
import { usePosting, type PostingState } from './usePosting'

export type StocktakingProps = {
  slug: string, close: () => void, saved: () => void, storeId?: string, lotId?: string, ingredientId?: string
}

type Found = { key: string, store: string, ingredient: string, code: string, expires: string, count: string }

function CountEditor({ data, state, storeId, lotId, ingredientId }: {
  data: LotWorkspace, state: PostingState
} & Pick<StocktakingProps, 'storeId' | 'lotId' | 'ingredientId'>) {
  const [selected, setSelected] = useState(storeId ?? data.balances.find(b => b.lot_id === lotId)?.store_id ?? '')
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [found, setFound] = useState<Found[]>([])
  const [reason, setReason] = useState('')
  const [search, setSearch] = useState(ingredientId ? data.ingredients.find(i => i.id === ingredientId)?.name ?? '' : '')
  const [error, setError] = useState('')
  const store = data.stores.find(item => item.id === selected)?.id ?? data.stores[0]?.id ?? ''
  const balances = data.balances.filter(item => item.store_id === store)
  const visible = balances.filter(item => {
    const name = data.ingredients.find(i => i.id === item.ingredient_id)?.name ?? ''
    return (name + ' ' + (item.lot_code ?? '')).toLocaleLowerCase('ro-RO').includes(search.trim().toLocaleLowerCase('ro-RO'))
  })
  const newRows = found.filter(item => item.store === store)
  const key = (lot: string) => store + ':' + lot

  function updateFound(id: string, patch: Partial<Found>) {
    setFound(previous => previous.map(item => item.key === id ? { ...item, ...patch } : item))
    setError('')
  }

  function addFound() {
    setFound(previous => [...previous, {
      key: newId(), store, ingredient: ingredientId ?? data.ingredients[0]?.id ?? '', code: '', expires: '', count: '',
    }])
    setError('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    const lines: CountLine[] = []
    for (const balance of balances) {
      const raw = counts[key(balance.lot_id)]?.trim()
      if (!raw) continue
      const counted = parseQuantity(raw)
      if (counted === undefined) return setError('Folosește cantități între 0 și 999.999,999, cu cel mult trei zecimale.')
      lines.push({ ingredient_id: balance.ingredient_id, lot_id: balance.lot_id,
        expected_qty: balance.quantity, revision: balance.revision, counted_qty: counted })
    }
    const foundKeys = new Set<string>()
    for (const row of newRows) {
      const counted = parseQuantity(row.count)
      const code = row.code.trim()
      const foundKey = [row.ingredient, code.toLocaleLowerCase('ro-RO'), row.expires].join(':')
      if (!data.ingredients.some(i => i.id === row.ingredient) || !code || code.length > 80 || !counted) {
        return setError('Completează ingredientul, codul și cantitatea pozitivă pentru fiecare lot găsit.')
      }
      if (foundKeys.has(foundKey)) return setError('Ai introdus de două ori același lot găsit.')
      foundKeys.add(foundKey)
      lines.push({ ingredient_id: row.ingredient, lot_id: null, expected_qty: 0, revision: 0,
        counted_qty: counted, lot_code: code, ...(row.expires ? { expires_on: row.expires } : {}) })
    }
    if (!store || !lines.length || lines.length > 100) return setError('Completează între 1 și 100 de loturi pentru această gestiune.')
    if (!reason.trim()) return setError('Introdu motivul inventarierii.')
    state.review({ kind: 'count', store, lines, reason: reason.trim(), id: newId() })
  }

  if (!data.stores.length) return <p role="status">Nu există gestiuni disponibile în această locație.</p>
  return <form className="edit-form lot-editor" onSubmit={submit}>
    <p>Numără loturile din gestiunea aleasă. Completează cantitatea fizică pentru fiecare lot verificat. Câmpurile goale rămân neînregistrate.</p>
    <label>Gestiune
      <select value={store} onChange={event => { setSelected(event.target.value); setError(''); setSearch('') }}>
        {data.stores.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select>
    </label>
    <label>Caută ingredient sau lot
      <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    <ul className="lot-lines">{visible.map(balance => {
      const ingredient = data.ingredients.find(item => item.id === balance.ingredient_id)
      const raw = counts[key(balance.lot_id)] ?? ''
      const counted = parseQuantity(raw)
      return <li key={balance.lot_id}>
        <strong>{ingredient?.name ?? 'Ingredient'} · {lotName(balance)}</strong>
        <span>În sistem · {quantity(balance.quantity)} {ingredient?.unit}</span>
        <label>Cantitate fizică ({ingredient?.unit})
          <input inputMode="decimal" value={raw} placeholder="Necompletat" onChange={event => {
            setCounts(previous => ({ ...previous, [key(balance.lot_id)]: event.target.value })); setError('')
          }} />
        </label>
        {counted !== undefined && <span>Diferență · {delta(Math.round((counted - balance.quantity) * 1000) / 1000)}</span>}
      </li>
    })}</ul>
    {!visible.length && <p role="status">Nu există loturi pentru selecția curentă.</p>}
    {newRows.map(row => <fieldset className="lot-found" key={row.key}>
      <legend>Lot găsit fizic</legend>
      <label>Ingredient
        <select value={row.ingredient} onChange={event => updateFound(row.key, { ingredient: event.target.value })}>
          {data.ingredients.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label>Cod lot
        <input value={row.code} maxLength={80} onChange={event => updateFound(row.key, { code: event.target.value })} />
      </label>
      <label>Expirare (opțional)
        <input type="date" value={row.expires} onChange={event => updateFound(row.key, { expires: event.target.value })} />
      </label>
      <label>Cantitate găsită ({data.ingredients.find(i => i.id === row.ingredient)?.unit})
        <input inputMode="decimal" value={row.count} onChange={event => updateFound(row.key, { count: event.target.value })} />
      </label>
      <button type="button" className="dv-secondary" onClick={() => setFound(old => old.filter(i => i.key !== row.key))}>
        <Trash2 /> Elimină lotul găsit
      </button>
    </fieldset>)}
    <button type="button" className="dv-secondary" disabled={!data.ingredients.length} onClick={addFound}>
      <Plus /> Adaugă lot găsit
    </button>
    <label>Motivul inventarierii
      <input required maxLength={100} value={reason} onChange={event => setReason(event.target.value)} />
    </label>
    {error && <p role="alert" className="error">{error}</p>}
    <p role="status">{balances.filter(item => counts[key(item.lot_id)]?.trim()).length + newRows.length} loturi completate în gestiunea aleasă.</p>
    <button className="primary">Verifică diferențele</button>
  </form>
}

export function StocktakeDialog({ slug, close, saved, ...selection }: StocktakingProps) {
  const state = usePosting(slug, () => { saved(); close() })
  return <PostingDialog title="Inventariere fizică" close={close} state={state} permission="stock">
    {state.workspace && <CountEditor data={state.workspace} state={state} {...selection} />}
  </PostingDialog>
}
