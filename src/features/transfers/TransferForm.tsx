import { useState } from 'react'
import { dispatchTransfer, UncertainDispatch } from './api'
import { format, storeLabel, type DraftLine, type Workspace } from './model'

export function TransferForm({
  slug,
  data,
  venueId,
  saved,
}: {
  slug: string
  data: Workspace
  venueId: string
  saved: () => void
}) {
  const [source, setSource] = useState('')
  const [destination, setDestination] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([{ ingredient: '', quantity: '' }])
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [error, setError] = useState('')
  const local = data.stores.filter((s) => s.venue_id === venueId)
  const choices = data.balances.filter((b) => b.store_id === source && b.quantity > 0)
  function changed() {
    setRequestId(crypto.randomUUID())
    setError('')
  }
  function updateLine(index: number, patch: Partial<DraftLine>) {
    changed()
    setLines((old) => old.map((l, i) => (i === index ? { ...l, ...patch } : l)))
  }
  async function submit() {
    if (!source || !destination || source === destination) return
    setBusy(true)
    setError('')
    try {
      await dispatchTransfer(slug, source, destination, lines, requestId)
      setUncertain(false)
      changed()
      setLines([{ ingredient: '', quantity: '' }])
      setDestination('')
      saved()
    } catch (e) {
      if (e instanceof UncertainDispatch || !(e instanceof Error)) {
        setUncertain(true)
        setError(new UncertainDispatch().message)
      } else setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="dv-surface dv-section"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <h3>Transfer nou</h3>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <fieldset disabled={busy || uncertain} className="dv-section">
        <label>
          Gestiune sursă
          <select
            value={source}
            required
            onChange={(e) => {
              changed()
              setSource(e.target.value)
              setDestination('')
              setLines([{ ingredient: '', quantity: '' }])
            }}
          >
            <option value="">Alege sursa</option>
            {local.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Destinație
          <select
            value={destination}
            required
            onChange={(e) => {
              changed()
              setDestination(e.target.value)
            }}
          >
            <option value="">Alege destinația</option>
            {data.stores
              .filter((s) => s.id !== source)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {storeLabel(s)}
                </option>
              ))}
          </select>
        </label>
        {lines.map((l, i) => (
          <div key={i} className="dv-tools">
            <label>
              Ingredient
              <select
                required
                value={l.ingredient}
                onChange={(e) => updateLine(i, { ingredient: e.target.value })}
              >
                <option value="">Alege ingredientul</option>
                {choices.map((b) => (
                  <option key={b.ingredient_id} value={b.ingredient_id}>
                    {b.name} · {format(b.quantity)} {b.unit}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Cantitate
              <input
                required
                inputMode="decimal"
                value={l.quantity}
                onChange={(e) => updateLine(i, { quantity: e.target.value })}
              />
            </label>
            {lines.length > 1 && (
              <button
                type="button"
                className="dv-secondary"
                onClick={() => {
                  changed()
                  setLines(lines.filter((_, n) => n !== i))
                }}
              >
                Elimină
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="dv-secondary"
          disabled={lines.length >= 100}
          onClick={() => {
            changed()
            setLines([...lines, { ingredient: '', quantity: '' }])
          }}
        >
          Adaugă ingredient
        </button>
      </fieldset>
      <button className="primary" disabled={busy}>
        {uncertain ? 'Reîncearcă aceeași expediere' : 'Expediază transferul'}
      </button>
    </form>
  )
}
