import { useState } from 'react'
import { localTime } from '../booking/time'
import { ActionDialog, type DialogProps } from '../floor/ActionDialog'
import { capacity, kinds, people } from '../floor/model'
import { propose, save } from './api'
import { useConflicts } from './Editor'
import { interval, type Place, type Reservation } from './model'

type Props = DialogProps & {
  slug: string
  places: Place[]
  revision: number
  row: Reservation
  saved: (message: string, day?: string) => void
}

function isPreferred(place: Place, row: Reservation) {
  return row.preferred_id === place.id && row.preferred_label === place.label && row.space_id === place.spaceId
}

function availablePlaces(places: Place[], row: Reservation, taken: Set<string>) {
  return places.filter(p => p.kind === row.kind && p.seats >= row.guests_count && !taken.has(p.id))
    .sort((a, b) => Number(isPreferred(b, row)) - Number(isPreferred(a, row))
      || Number(b.spaceId === row.space_id) - Number(a.spaceId === row.space_id)
      || a.seats - b.seats)
}

export function RequestReview({ slug, places, revision, row, saved, ...dialog }: Props) {
  const [selected, select] = useState(row.preferred_id ?? '')
  const start = localTime(row.starts_at)
  const end = localTime(row.ends_at)
  const { busy, error } = useConflicts(slug, start, end, row.id, revision)
  const available = busy ? availablePlaces(places, row, busy) : []
  const preferred = available.find(p => isPreferred(p, row))
  const chosen = available.find(p => p.id === selected)
  const confirm = !!chosen && chosen === preferred

  async function submit() {
    if (!chosen) return
    if (!confirm) {
      await propose(row, chosen.id)
      saved('Am propus „' + chosen.label + '”. Clientul poate răspunde din meniu.')
      return
    }
    await save(slug, chosen.id, {
      customer_name: row.customer_name, contact: row.contact, notes: row.notes,
      guests_count: row.guests_count, starts_at: start, ends_at: end,
    }, row)
    saved('Rezervare confirmată la ' + chosen.label + '.', start.slice(0, 10))
  }

  return <ActionDialog {...dialog} title={row.preferred_label ? 'Verifică locul' : 'Propune un loc'}
    submit={submit} disabled={!chosen} action={confirm ? 'Confirmă rezervarea' : 'Trimite propunerea'}>
    <div className="res-summary">
      <strong>{row.customer_name} · {people(row.guests_count)}</strong>
      <p>{interval(row)}</p>
      <p>{row.space_name} · {row.preferred_label ?? kinds[row.kind]}</p>
      {row.notes && <p className="res-notes">{row.notes}</p>}
    </div>
    {row.proposed_label && <p>Ai propus deja „{row.proposed_label}”. O nouă propunere o înlocuiește.</p>}
    {row.declined_label && <p>Clientul a refuzat „{row.declined_label}”.</p>}
    <div role="status" className="res-hint">
      {error ? <><span className="error">{error}</span>
        <button type="button" className="text-button" onClick={dialog.refresh}>Reverifică</button></>
        : !busy ? 'Verific disponibilitatea…'
        : !available.length ? 'Nu sunt locuri disponibile pentru acest grup în intervalul solicitat.'
        : preferred ? 'Locul preferat este disponibil. Îl poți confirma sau poți propune alt loc.'
        : row.preferred_label ? 'Locul preferat nu mai este disponibil în forma solicitată. Propune o alternativă.'
        : 'Alege un loc pentru intervalul solicitat.'}
    </div>
    {available.length > 0 && <label>Locuri disponibile
      <select value={chosen?.id ?? ''} required onChange={event => select(event.target.value)}>
        <option value="">Alege locul</option>
        {available.map(p => <option key={p.id} value={p.id}>
          {[p.label, p.area, capacity(p.seats), p === preferred && 'Preferat'].filter(Boolean).join(' · ')}
        </option>)}
      </select>
    </label>}
    {chosen && <p>{chosen.label} · {chosen.area} · {capacity(chosen.seats)}</p>}
    {chosen && !confirm && <p className="res-meta">
      Clientul decide dacă acceptă. Locul rămâne disponibil până la confirmare.
    </p>}
  </ActionDialog>
}
