import { X } from 'lucide-react'
import { IconButton } from '../../../shared/ui/IconButton'
import type { IngredientIndex } from '../model'
import type { DraftLine } from './parser'

type Props = {
  line: DraftLine
  ingredients: IngredientIndex
  change: (line: DraftLine) => void
  remove: () => void
}

export function LineEditor({ line, ingredients, change, remove }: Props) {
  const { source, index, ingredientId, unit } = line
  const label = (index + 1) + ' · ' + (source.name || 'Articol fără nume')
  function match(id: string, nextUnit: DraftLine['unit']) {
    // A package and a kilogram can have unrelated quantities and costs.
    // Keep imported figures only while their normalized units still match.
    const sameUnit = unit === nextUnit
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
    {(!line.price || !line.quantity) && <small className="inv-low">
      Completează cantitatea și costul pentru unitatea din gestiune.
    </small>}
  </section>
}
