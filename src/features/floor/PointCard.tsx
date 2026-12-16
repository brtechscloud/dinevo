import { BedDouble, BellRing, CalendarDays, Pencil, QrCode, Utensils, Wine } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import type { Point, Staff } from '../../shared/workspace'
import { localTime } from '../booking/time'
import { Cover } from '../media'
import { capacity, kinds, occupancy, since, staffName, type Booking } from './model'

export type Panel =
  | { kind: 'new' }
  | { kind: 'qr' | 'edit' | 'open', id: string }
  | { kind: 'visit', id: string, visitId: string, openedFrom?: Point }

type Props = {
  point: Point
  booking?: Booking
  person?: Staff
  requested: boolean
  admin: boolean
  working: boolean
  service: boolean
  reservations: boolean
  show: (panel: Panel) => void
}

const icons = { table: Utensils, bar: Wine, room: BedDouble }

const when = new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function PointCard({ point, person, requested, admin, working, service, reservations, show, booking }: Props) {
  const { id, label, visit, seats } = point
  const status = occupancy(point, booking)
  const day = booking && !booking.active ? '&zi=' + localTime(booking.starts_at).slice(0, 10) : ''
  const Icon = icons[point.kind]
  return <article className="floor-card" aria-label={label}>
    <div className="floor-head">
      <span className="floor-caption"><Icon aria-hidden="true" />{kinds[point.kind]} · {visit && visit.party_size + '/'}{capacity(seats)}</span>
      {service && <span className={'floor-' + status.state}>{status.label}</span>}
    </div>
    <Cover id={id} name={label} className="media-point" />
    <h3>{label}</h3>
    {visit && <div className="floor-caption">
      <p>De la <time dateTime={visit.opened_at}>{since(visit.opened_at)}</time></p>
      <p>{person ? staffName(person) : 'Fără ospătar'}</p>
    </div>}
    {requested && <span className="floor-request"><BellRing aria-hidden="true" />Cerere activă</span>}
    {reservations && <a className="floor-calendar" href={'#rezervari?punct=' + id + day}><CalendarDays />
      {booking ? 'Rezervare · ' + when.format(new Date(booking.starts_at)) : 'Rezervări'}</a>}
    <div className="floor-controls">
      {service && (visit
        ? <button className="dv-secondary" onClick={() => show({ kind: 'visit', id, visitId: visit.id })}>
          Vezi vizita
        </button>
        : working && status.state === 'free' && <button className="dv-secondary" onClick={() => show({ kind: 'open', id })}>Deschide vizita</button>)}
      <IconButton label={'Cod QR pentru ' + label} onClick={() => show({ kind: 'qr', id })}><QrCode /></IconButton>
      {admin && <IconButton label={'Editează ' + label} onClick={() => show({ kind: 'edit', id })}><Pencil /></IconButton>}
    </div>
  </article>
}
