import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import { kinds, people } from '../floor/model'
import { addDays, interval, labels, today, type Panel, type Place, type Reservation } from './model'

export function DayPicker({ day, change }: { day: string, change: (day: string) => void }) {
  return <div className="res-day">
    <IconButton label="Ziua precedentă" onClick={() => change(addDays(day, -1))}><ChevronLeft /></IconButton>
    <input type="date" aria-label="Ziua rezervărilor" value={day} onChange={event => {
      if (event.target.value) change(event.target.value)
    }} />
    <IconButton label="Ziua următoare" onClick={() => change(addDays(day, 1))}><ChevronRight /></IconButton>
    <button className="text-button" disabled={day === today()} onClick={() => change(today())}>Azi</button>
  </div>
}

type ActionsProps = {
  row: Reservation
  place?: Place
  edit: (panel: Panel) => void
}

function Actions({ row, place, edit }: ActionsProps) {
  if (row.status === 'arrived') return <a className="back" href={place ? '#sala?vizita=' + place.id : '#sala'}>Vezi vizita</a>
  if (row.status !== 'pending' && row.status !== 'confirmed') return null
  const pending = row.status === 'pending'
  const started = Date.parse(row.starts_at) <= Date.now()
  const active = !pending && started && Date.now() < Date.parse(row.ends_at)
  return <div className="dv-tools res-actions">
    {active && (place?.visit ? <span className="res-meta">Loc ocupat acum</span> :
      <button className="primary" onClick={() => edit({ mode: 'arrive', row })}>Sosire</button>)}
    {pending && row.preferred_id ? <button className="primary" onClick={() => edit({ mode: 'respond', row })}>
      Verifică locul
    </button> : <button className={pending ? 'primary' : 'dv-secondary'} onClick={() => edit({ mode: 'edit', row })}>
      {pending ? 'Alege locul' : 'Modifică'}
    </button>}
    {pending && !row.preferred_id && <button className="dv-secondary" onClick={() => edit({ mode: 'respond', row })}>
      Propune un loc
    </button>}
    {!pending && started &&
      <button className="text-button" onClick={() => edit({ mode: 'no_show', row })}>Neprezentare</button>}
    <button className="text-button" onClick={() => edit({ mode: 'cancel', row })}>
      {pending ? 'Respinge' : 'Anulează'}
    </button>
  </div>
}

type ListProps = {
  rows: Reservation[]
  places: Place[]
  queue: boolean
  working: boolean
  edit: ActionsProps['edit']
}

export function Agenda({ rows, places, queue, working, edit }: ListProps) {
  const points = new Map(places.map(point => [point.id, point]))
  if (!rows.length) return <div className="dv-tools res-meta">
    <CalendarDays aria-hidden />{queue ? 'Nu ai cereri de confirmat.' : 'Nu există rezervări pentru selecția curentă.'}
  </div>
  return <ul className="res-list">
    {rows.map(row => {
      const place = row.point_id ? points.get(row.point_id) : undefined
      const live = row.status === 'confirmed' || row.status === 'arrived'
      const location = [row.point_label || kinds[row.kind], (live && place?.area) || row.space_name].filter(Boolean).join(' · ')
      return <li key={row.id} className="res-row">
        <div>
          <strong>{interval(row)}</strong>
          <p className="res-meta">{location}</p>
          <span className="res-status" data-status={row.status}>
            {row.proposed_label ? 'Așteptăm răspunsul clientului' : labels[row.status]}
          </span>
          {row.preferred_label && <p className="res-preference">Preferință · <strong>{row.preferred_label}</strong></p>}
          {row.proposed_label && <p className="res-meta">Loc propus · {row.proposed_label}</p>}
          {row.declined_label && <p className="res-meta">Clientul a refuzat locul „{row.declined_label}”.</p>}
        </div>
        <div>
          <h3>{row.customer_name}</h3>
          <p>{people(row.guests_count)}</p>
          {row.contact && <p className="res-meta">{row.contact}</p>}
          {row.notes && <p className="res-notes">{row.notes}</p>}
        </div>
        {working && <Actions {...{ row, place, edit }} />}
      </li>
    })}
  </ul>
}
