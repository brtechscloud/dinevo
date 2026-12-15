import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Point } from '../../shared/workspace'
import { PointMedia, usePointMedia } from '../media'
import { ActionDialog, type DialogProps } from './ActionDialog'
import { removePoint, savePoint } from './api'
import { kinds } from './model'

type Props = DialogProps & {
  slug: string
  point?: Point
  points: Point[]
  zone: string
  zones: string[]
  requested: boolean
  editingPlan?: boolean
  saved: (zone: string) => void
}

export function PointEditor({ slug, point, points, zone, zones, requested, saved, editingPlan, ...dialog }: Props) {
  const [removing, setRemoving] = useState(false)
  const [original] = useState(point)
  const media = usePointMedia(point?.id)
  const [selectedZone, setZone] = useState(point?.zone ?? (zone || 'Sală'))
  const [kind, setKind] = useState(point?.kind ?? 'table')
  const occupied = !!point?.visit
  const minimum = point?.visit?.party_size ?? 1
  const last = points.reduce((n, p) => p.zone === selectedZone.trim() ? Math.max(n, p.position) : n, 0)
  const changed = !!(point && original && (
    point.label !== original.label || point.zone !== original.zone || point.kind !== original.kind ||
    point.seats !== original.seats || point.position !== original.position
  ))
  const warning = changed && <p className="error" role="alert">
    Punctul s-a modificat între timp. Redeschide formularul pentru a vedea noile date.
  </p>

  if (point && removing) return <ActionDialog {...dialog} key="remove" danger title="Elimini punctul?"
    action="Elimină punctul" disabled={changed || occupied || requested}
    submit={async () => { await removePoint(point.id); dialog.close() }}>
    <p>Codul QR pentru „{point.label}” nu va mai permite servirea.</p>
    {warning}
    {(occupied || requested) && <p role="alert">Încheie mai întâi vizita și cererile active.</p>}
  </ActionDialog>

  async function save(form: FormData) {
    const area = selectedZone.trim()
    await savePoint(slug, {
      label: String(form.get('label')).trim(),
      zone: area,
      kind,
      seats: Number(form.get('seats')),
      position: Number(form.get('position')),
    }, point?.id, media.change)
    saved(area)
  }

  return <ActionDialog {...dialog} title={point ? 'Editează punctul' : 'Adaugă punct de servire'}
    submit={save} disabled={changed || media.busy} action={point ? 'Salvează' : 'Adaugă punct'}
    secondary={!editingPlan && point && <button type="button" className="floor-remove" onClick={() => setRemoving(true)}
      disabled={changed || occupied || requested}><Trash2 aria-hidden="true" />Elimină</button>}>
    {editingPlan && <p className="floor-caption">Detaliile punctului se salvează separat de poziția din plan.</p>}
    <label>Denumire
      <input name="label" required readOnly={occupied} maxLength={60} pattern=".*\S.*" defaultValue={point?.label}
        placeholder="Masa 4, bar sau camera 12" />
    </label>
    <label>Zonă
      <input list="floor-zones" required maxLength={60} pattern=".*\S.*" value={selectedZone}
        onChange={event => setZone(event.target.value)} />
      <datalist id="floor-zones">{zones.map(name => <option key={name} value={name} />)}</datalist>
      <span className="floor-caption">Alege o zonă sau scrie numele uneia noi.</span>
    </label>
    <label>Tip
      <select disabled={occupied} value={kind} onChange={event => setKind(event.target.value as Point['kind'])}>
        {Object.entries(kinds).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <div className="floor-pair">
      <label>Locuri
        <input type="number" name="seats" inputMode="numeric" min={minimum} max={200} required
          defaultValue={point?.seats ?? 4} />
      </label>
      <label>Ordine în zonă
        <input type="number" name="position" inputMode="numeric" min={0} max={999999} required
          defaultValue={point?.position ?? Math.min(999999, last + 1)} />
      </label>
    </div>
    <PointMedia media={media} />
    {warning}
    {!changed && point && <p className="floor-caption">{occupied || requested
      ? 'Poți elimina punctul după ce închei vizita și cererile active.'
      : 'Codul QR rămâne același după editare.'}</p>}
  </ActionDialog>
}
