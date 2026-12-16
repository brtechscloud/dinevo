import { useState, type FormEvent } from 'react'
import { newId } from '../../shared/id'
import type { LotWorkspace } from '../../shared/api/lots'
import { delta, lotName, parseQuantity, PostingDialog, quantity } from './PostingDialog'
import type { PostingState } from './usePosting'
import { usePosting } from './usePosting'
import type { StocktakingProps } from './StocktakeDialog'

function LossEditor({ data, state, storeId, lotId, ingredientId }: {
  data: LotWorkspace, state: PostingState
} & Pick<StocktakingProps, 'storeId' | 'lotId' | 'ingredientId'>) {
  const [selectedStore, setStore] = useState(storeId ?? data.balances.find(b => b.lot_id === lotId)?.store_id ?? data.stores[0]?.id ?? '')
  const [selectedLot, setLot] = useState(() => {
    const initialStore = storeId ?? data.balances.find(b => b.lot_id === lotId)?.store_id ?? data.stores[0]?.id
    const initialLots = data.balances.filter(b => b.store_id === initialStore && b.quantity > 0)
    return initialLots.find(b => b.lot_id === lotId)?.lot_id
      ?? initialLots.find(b => b.ingredient_id === ingredientId)?.lot_id ?? initialLots[0]?.lot_id ?? ''
  })
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const store = data.stores.find(item => item.id === selectedStore)?.id ?? data.stores[0]?.id ?? ''
  const lots = data.balances.filter(item => item.store_id === store && item.quantity > 0)
  const lot = lots.find(item => item.lot_id === selectedLot)
  const ingredient = data.ingredients.find(item => item.id === lot?.ingredient_id)
  const parsed = parseQuantity(amount)

  function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!lot || parsed === undefined || parsed <= 0 || parsed > lot.quantity) {
      return setError('Introdu o cantitate pozitivă, de cel mult trei zecimale, în limita soldului lotului.')
    }
    if (!reason.trim()) return setError('Introdu motivul pierderii.')
    state.review({ kind: 'loss', store, reason: reason.trim(), id: newId(), lines: [{
      ingredient_id: lot.ingredient_id, lot_id: lot.lot_id, expected_qty: lot.quantity,
      revision: lot.revision, quantity: parsed,
    }] })
  }

  if (!data.stores.length) return <p role="status">Nu există gestiuni disponibile în această locație.</p>
  return <form className="edit-form lot-editor" onSubmit={submit}>
    <p>Alege gestiunea și lotul din care scazi pierderea. Soldul se modifică după confirmare.</p>
    <label>Gestiune
      <select value={store} onChange={event => {
        setStore(event.target.value); setLot(''); setAmount(''); setError('')
      }}>
        {data.stores.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select>
    </label>
    {lots.length ? <>
      <label>Lot
        <select required value={lot?.lot_id ?? ''} onChange={event => { setLot(event.target.value); setAmount(''); setError('') }}>
          <option value="" disabled>Alege un lot</option>
          {lots.map(item => {
            const name = data.ingredients.find(i => i.id === item.ingredient_id)
            return <option key={item.lot_id} value={item.lot_id}>
              {name?.name} · {lotName(item)} · {quantity(item.quantity)} {name?.unit}
            </option>
          })}
        </select>
      </label>
      <label>Cantitate pierdută ({ingredient?.unit})
        <input inputMode="decimal" required value={amount} placeholder="Ex. 0,250" onChange={event => {
          setAmount(event.target.value); setError('')
        }} />
      </label>
      {lot && parsed !== undefined && parsed > 0 && <p role="status">
        Sold după pierdere · {quantity(lot.quantity)} {delta(-parsed)} = {quantity(Math.round((lot.quantity - parsed) * 1000) / 1000)} {ingredient?.unit}
      </p>}
      <label>Motivul pierderii
        <input required maxLength={100} value={reason} placeholder="Ex. Produs expirat"
          onChange={event => setReason(event.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={!lot}>Verifică pierderea</button>
    </> : <p role="status">Nu există loturi cu sold pozitiv în această gestiune.</p>}
  </form>
}

export function LotLossDialog({ slug, close, saved, ...selection }: StocktakingProps) {
  const state = usePosting(slug, () => { saved(); close() })
  return <PostingDialog title="Înregistrează pierdere pe lot" close={close} state={state} permission="stock">
    {state.workspace && <LossEditor data={state.workspace} state={state} {...selection} />}
  </PostingDialog>
}
