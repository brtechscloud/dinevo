import { BedDouble, BellRing, Pencil, QrCode, Utensils, Wine } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import type { Point, Staff } from '../../shared/workspace'
import { capacity, kinds, people, since, staffName } from './model'

export type Panel =
  | { kind: 'new' }
  | { kind: 'qr' | 'edit' | 'open', id: string }
  | { kind: 'visit', id: string, visitId: string, openedFrom?: Point }

type Props = {
  point: Point
  person?: Staff
  requested: boolean
  admin: boolean
  working: boolean
  show: (panel: Panel) => void
}

const icons = { table: Utensils, bar: Wine, room: BedDouble }

export function PointCard({ point, person, requested, admin, working, show }: Props) {
  const { id, label, visit, seats } = point
  const Icon = icons[point.kind]
  return <article className="floor-card" aria-label={label}>
    <div className="floor-head">
      <span className="floor-caption"><Icon aria-hidden="true" />{kinds[point.kind]} · {capacity(seats)}</span>
      <span className={visit ? 'floor-busy' : 'floor-free'}>{visit ? 'Ocupat' : 'Liber'}</span>
    </div>
    <h3>{label}</h3>
    {visit && <div className="floor-caption">
      <p>{people(visit.party_size)} · <time dateTime={visit.opened_at}>{since(visit.opened_at)}</time></p>
      <p>{person ? staffName(person) : 'Fără ospătar'}</p>
    </div>}
    {requested && <span className="floor-request"><BellRing aria-hidden="true" />Cerere activă</span>}
    <div className="floor-controls">
      {visit
        ? <button className="dv-secondary" onClick={() => show({ kind: 'visit', id, visitId: visit.id })}>
          Vezi vizita
        </button>
        : working && <button className="dv-secondary" onClick={() => show({ kind: 'open', id })}>Deschide vizita</button>}
      <IconButton label={'Cod QR pentru ' + label} onClick={() => show({ kind: 'qr', id })}><QrCode /></IconButton>
      {admin && <IconButton label={'Editează ' + label} onClick={() => show({ kind: 'edit', id })}><Pencil /></IconButton>}
    </div>
  </article>
}
