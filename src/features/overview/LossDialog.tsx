import { useRef, useState, type FormEvent } from 'react'
import { Dialog } from '../../shared/ui/Dialog'
import { LossError, recordLoss } from './api'
import { milli, quantity } from './model'
import './overview.css'

type LossIngredient = { id: string; name: string; unit: string; stock: string }

export function LossDialog({
  slug,
  ingredients,
  close,
  saved,
}: {
  slug: string
  ingredients: LossIngredient[]
  close: () => void
  saved: () => void
}) {
  const request = useRef(crypto.randomUUID())
  const submitted = useRef<{ ingredient: string; quantity: number; reason: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(ingredients[0]?.id ?? '')
  const item = ingredients.find((i) => i.id === selected)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !item) return
    if (!uncertain) {
      const form = new FormData(event.currentTarget)
      const raw = String(form.get('quantity') ?? '')
        .trim()
        .replace(',', '.')
      const reason = String(form.get('reason') ?? '').trim()
      if (!/^\d{1,6}(\.\d{1,3})?$/.test(raw) || Number(raw) <= 0 || !reason) {
        setError('Introdu o cantitate pozitivă, cu cel mult trei zecimale, și un motiv.')
        return
      }
      submitted.current = { ingredient: selected, quantity: Number(raw), reason }
    }
    const payload = submitted.current
    if (!payload) return
    setBusy(true)
    setError('')
    try {
      await recordLoss(slug, payload.ingredient, payload.quantity, payload.reason, request.current)
      saved()
    } catch (failure) {
      setUncertain(!(failure instanceof LossError) || failure.uncertain)
      setError(
        failure instanceof Error ? failure.message : 'Confirmarea lipsește. Verifică istoricul.',
      )
      setBusy(false)
    }
  }

  return (
    <Dialog
      close={() => {
        if (!busy) close()
      }}
    >
      <h2 id="dialog-title">Înregistrează pierdere</h2>
      <p>Scădem cantitatea din stocul de servire.</p>
      <form className="edit-form" onSubmit={submit}>
        <fieldset className="ov-fields" disabled={busy || uncertain}>
          <label>
            Ingredient
            <select value={selected} onChange={(event) => setSelected(event.target.value)} required>
              {ingredients.map((i) => (
                <option value={i.id} key={i.id}>
                  {i.name} · {quantity(milli(i.stock))} {i.unit}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cantitate {item && `(${item.unit})`}
            <input name="quantity" inputMode="decimal" required placeholder="Ex. 0,250" />
          </label>
          <label>
            Motiv
            <input name="reason" maxLength={100} required placeholder="Ex. Produs expirat" />
          </label>
        </fieldset>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy || !item}>
          {busy ? 'Se înregistrează…' : uncertain ? 'Verifică aceeași cerere' : 'Înregistrează'}
        </button>
      </form>
    </Dialog>
  )
}
