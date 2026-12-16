import type { Dispatch, SetStateAction } from 'react'
import { lei, today, type Data, type Draft, type Supplier } from './model'

type Props = {
  data: Data
  supplier: string
  selected: Supplier | undefined
  day: string
  draft: Draft[]
  review: boolean
  busy: boolean
  setSupplier: (v: string) => void
  setDay: (v: string) => void
  setDraft: Dispatch<SetStateAction<Draft[]>>
  setReview: (v: boolean) => void
  setError: (v: string) => void
  add: (id: string, quantity?: number) => void
  changeLine: (id: string, field: 'quantity' | 'price', value: string) => void
  lines: () => unknown
  place: () => Promise<void>
  run: (action: () => Promise<void>) => Promise<void>
}
export function OrderEditor({
  data,
  supplier,
  selected,
  day,
  draft,
  review,
  busy,
  setSupplier,
  setDay,
  setDraft,
  setReview,
  setError,
  add,
  changeLine,
  lines,
  place,
  run,
}: Props) {
  const item = (id: string) => data.ingredients.find((i) => i.id === id)
  return (
    <>
      <h3>Pregătește comanda</h3>
      <label>
        Furnizor
        <select
          value={supplier}
          onChange={(e) => {
            setSupplier(e.target.value)
            const vendor = data.suppliers.find((s) => s.id === e.target.value)
            setDraft((d) =>
              d.map((l) => {
                const price = data.prices.find(
                  (p) => p.ingredient_id === l.ingredient_id && p.supplier === vendor?.name,
                )?.unit_bani
                return { ...l, price: price === undefined ? '' : lei(price) }
              }),
            )
            setReview(false)
          }}
        >
          <option value="">Alege furnizorul</option>
          {data.suppliers
            .filter((s) => s.active)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Data livrării
        <input
          type="date"
          min={today()}
          value={day}
          onChange={(e) => {
            setDay(e.target.value)
            setReview(false)
          }}
        />
      </label>
      <label>
        Adaugă ingredient
        <select value="" onChange={(e) => add(e.target.value)}>
          <option value="">Alege ingredientul</option>
          {data.ingredients
            .filter((i) => !draft.some((d) => d.ingredient_id === i.id))
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} · {i.unit}
                {selected?.ingredients.includes(i.id) ? ' · furnizat' : ''}
              </option>
            ))}
        </select>
      </label>
      {draft.map((l) => (
        <div key={l.ingredient_id} className="procurement-row">
          <strong>
            {item(l.ingredient_id)?.name} · {item(l.ingredient_id)?.unit}
          </strong>
          <label>
            Cantitate
            <input
              value={l.quantity}
              onChange={(e) => changeLine(l.ingredient_id, 'quantity', e.target.value)}
            />
          </label>
          {data.costs && (
            <label>
              Preț lei/unitate (opțional)
              <input
                placeholder="Necunoscut"
                value={l.price}
                onChange={(e) => changeLine(l.ingredient_id, 'price', e.target.value)}
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => {
              setDraft((d) => d.filter((x) => x !== l))
              setReview(false)
            }}
          >
            Elimină
          </button>
        </div>
      ))}
      {!review ? (
        <button
          type="button"
          disabled={!draft.length || !selected}
          onClick={() => {
            try {
              lines()
              setError('')
              setReview(true)
            } catch (e) {
              setError((e as Error).message)
            }
          }}
        >
          Verifică comanda
        </button>
      ) : (
        <div>
          <p>
            Confirmă {draft.length === 1 ? 'o linie' : draft.length + ' linii'} pentru {selected?.name}, livrare {day}.
          </p>
          <button type="button" className="primary" disabled={busy} onClick={() => void run(place)}>
            Aprobă și creează comanda
          </button>
        </div>
      )}
    </>
  )
}
