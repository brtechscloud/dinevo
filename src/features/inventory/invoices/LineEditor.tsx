import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { IconButton } from '../../../shared/ui/IconButton'
import type { Ingredient, IngredientIndex } from '../model'
import type { DraftLine } from './parser'
import { PlacementFields } from '../company/PlacementFields'
import type { ReceivingStore } from '../company/types'

type Props = {
  line: DraftLine
  stores: ReceivingStore[]
  receivedOn: string
  ingredients: IngredientIndex
  create: (name: string, unit: Ingredient['unit']) => Promise<Ingredient>
  change: (line: DraftLine) => void
  remove: () => void
}

export function LineEditor({ line, ingredients, change, remove, create, stores, receivedOn }: Props) {
  const { source, index, ingredientId, unit } = line
  const [adding, setAdding] = useState(false)
  const label = (index + 1) + ' · ' + (source.name || 'Articol fără nume')
  function match(id: string, nextUnit: DraftLine['unit']) {
    // A package and a kilogram can have unrelated quantities and costs.
    // Keep imported figures only while their normalized units still match.
    const sameUnit = unit === nextUnit
    setAdding(false)
    change({ ...line, ingredientId: id, unit: nextUnit,
      quantity: sameUnit ? line.quantity : '', price: sameUnit ? line.price : '' })
  }
  return <section className="inv-line inv-invoice-line" aria-label={label}>
    <div className="inv-row">
      <strong>{label}</strong>
      <IconButton label={'Elimină linia ' + (index + 1)} onClick={remove}><X /></IconButton>
    </div>
    <small>În factură · {source.quantity} {source.unit} {source.net
      ? '· valoare netă ' + source.net + ' lei'
      : '· preț ' + (source.price || 'nespecificat') + (source.price ? ' lei' : '')}</small>
    <div className="inv-invoice-columns">
      <label>Ingredient
        <select required value={ingredientId} onChange={event => {
          const id = event.target.value
          match(id, ingredients.get(id)?.unit ?? unit)
        }}>
          <option value="">Alege ingredientul</option>
          {[...ingredients.values()].map(item =>
            <option key={item.id} value={item.id}>{item.name} · {item.unit}</option>)}
        </select>
      </label>
      <label>Unitate
        <select required value={unit} onChange={event => match('', event.target.value as DraftLine['unit'])}>
          {!unit && <option value="" disabled>Alege</option>}
          <option value="kg">kg</option><option value="l">l</option><option value="buc">buc</option>
        </select>
      </label>
      <label>Cantitate
        <input required inputMode="decimal" value={line.quantity} maxLength={10}
          onChange={event => change({ ...line, quantity: event.target.value })} />
      </label>
      <label>Lei{unit ? '/' + unit : '/unitate'}
        <input required inputMode="decimal" value={line.price} maxLength={9}
          onChange={event => change({ ...line, price: event.target.value })} />
      </label>
    </div>
    <div className="inv-invoice-columns">
      <PlacementFields storeId={line.storeId ?? ''} lot={line.lot ?? ''} expires={line.expires ?? ''}
        referenceDate={receivedOn} stores={stores} change={patch => change({ ...line, ...patch })} />
    </div>
    {!ingredientId && (adding ? <NewIngredient line={line} create={create}
      cancel={() => setAdding(false)} added={item => match(item.id, item.unit)} />
      : <button type="button" className="text-button" onClick={() => setAdding(true)}>
        <Plus /> Ingredient nou
      </button>)}
    {(!line.price || !line.quantity) && <small className="inv-low">
      Completează cantitatea și costul pentru unitatea din gestiune.
    </small>}
  </section>
}

function NewIngredient({ line, create, cancel, added }: Pick<Props, 'line' | 'create'> & {
  cancel: () => void, added: (item: Ingredient) => void
}) {
  const [name, setName] = useState(line.source.name)
  const [unit, setUnit] = useState(line.unit)
  const [error, setError] = useState('')
  async function save() {
    if (!unit || !name.trim()) return
    setError('')
    try {
      added(await create(name.trim(), unit))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Verifică lista ingredientelor.')
    }
  }
  return <div className="inv-fields dv-surface">
    <div className="inv-row">
      <label>Nume ingredient<input autoFocus maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
      <label>Unitate în gestiune
        <select value={unit} onChange={event => setUnit(event.target.value as DraftLine['unit'])}>
          <option value="" disabled>Alege unitatea</option>
          <option value="kg">kg</option><option value="l">l</option><option value="buc">buc</option>
        </select>
      </label>
    </div>
    <small>Ingredientul rămâne în gestiune și dacă anulezi recepția.</small>
    {name.trim().length > 80 && <small className="inv-low">Scurtează numele la cel mult 80 de caractere.</small>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="dv-tools">
      <button type="button" className="dv-secondary" disabled={!name.trim() || name.trim().length > 80 || !unit}
        onClick={save}>Creează cu stoc zero</button>
      <button type="button" className="text-button" onClick={cancel}>Renunță</button>
    </div>
  </div>
}
