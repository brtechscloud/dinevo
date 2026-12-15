import { useState } from 'react'
import { Plus } from 'lucide-react'
import serviceArt from '../../../brand/assets/servire.svg'
import { Dialog } from '../../shared/ui/Dialog'
import type { WorkspaceProps } from '../../shared/workspace'
import { QRDialog } from '../qr/QRDialog'
import { PointCard, type Panel } from './PointCard'
import { PointEditor } from './PointEditor'
import { StartVisit, VisitDialog } from './VisitDialog'
import { groupedPoints, people } from './model'
import './floor.css'

function Floor({ slug, board, refresh }: WorkspaceProps) {
  const [selected, setZone] = useState('')
  const [filter, setFilter] = useState('')
  const [panel, show] = useState<Panel>()
  const { points, staff, requests } = board
  const admin = board.role === 'admin'
  const mine = staff.find(person => person.mine)
  const working = admin || !!mine?.shift_since
  const zones = [...new Set(points.map(p => p.zone))].sort((a, b) => a.localeCompare(b, 'ro', { numeric: true }))
  const zone = zones.includes(selected) ? selected : ''
  const groups = groupedPoints(points, zone, filter, mine?.id)
  const requested = new Set(requests.map(request => request.point_id))
  const byId = new Map(staff.map(person => [person.id, person]))
  const close = () => show(undefined)

  function dialog(view: Panel) {
    const point = view.kind === 'new' ? undefined : points.find(p => p.id === view.id)
    if (admin && (view.kind === 'new' || (view.kind === 'edit' && point))) {
      return <PointEditor {...{ slug, point, points, zone, zones, refresh, close }}
        requested={!!point && requested.has(point.id)}
        saved={area => { if (zone) setZone(area); setFilter(''); close() }} />
    }
    if (point && view.kind === 'qr') return <QRDialog name={point.label} pointId={point.id} slug={slug} close={close} />
    if (point && working && view.kind === 'open' && !point.visit) {
      return <StartVisit {...{ point, refresh, close }} opened={visitId => {
        setFilter('')
        show({ kind: 'visit', id: point.id, visitId, openedFrom: point })
      }} />
    }
    if (point?.visit && view.kind === 'visit' && point.visit.id === view.visitId) {
      return <VisitDialog key={point.visit.assignee} label={point.label} visit={point.visit}
        requested={requested.has(point.id)} {...{ staff, working, refresh, close }} />
    }
    const waiting = point && view.kind === 'visit' && view.openedFrom === point
    return <Dialog close={close}>
      <h2 id="dialog-title">{waiting ? 'Vizită deschisă' : 'Sala s-a schimbat'}</h2>
      <p role="status">{waiting ? 'Se actualizează PIN-ul pentru oaspeți.' : 'Verifică starea punctului de servire în sală.'}</p>
      <button className="dv-secondary" onClick={() => { refresh(); if (!waiting) close() }}>Actualizează sala</button>
    </Dialog>
  }

  const add = admin && <button className="primary" onClick={() => show({ kind: 'new' })}><Plus />Adaugă punct</button>
  const intro = <div className="floor-intro">
    <section className="floor-scene">
      <div>
        <h2>{admin ? 'Pregătește sala' : 'Sala e încă goală'}</h2>
        <p>{admin
          ? 'Fiecare masă, loc la bar sau cameră primește un cod QR pentru meniu, comenzi și servire.'
          : 'Punctele de servire apar aici când le adaugă administratorul.'}</p>
      </div>
      {add}
      <img src={serviceArt} alt="" width="256" height="288" />
    </section>
  </div>

  const plan = <div className="dv-section">
    <div className="dv-tools floor-filters">
      <select aria-label="Zonă" value={zone} onChange={event => setZone(event.target.value)}>
        <option value="">Toate zonele</option>
        {zones.map(name => <option key={name}>{name}</option>)}
      </select>
      <select aria-label="Puncte de servire" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">Toate punctele</option>
        <option value="free">Libere</option>
        <option value="busy">Ocupate</option>
        {mine && <option value="mine">În grija mea</option>}
      </select>
      {add}
    </div>
    {!working && <p className="floor-caption"><a href="#echipa">Începe tura</a> ca să gestionezi vizitele.</p>}
    {!groups.size && <div className="dv-tools">
      <p>Nu există puncte cu filtrele alese.</p>
      <button className="text-button" onClick={() => { setZone(''); setFilter('') }}>Șterge filtrele</button>
    </div>}
    {zones.map(name => {
      const list = groups.get(name)
      if (!list) return null
      const guests = list.reduce((sum, p) => sum + (p.visit?.party_size ?? 0), 0)
      return <section className="floor-zone" key={name}>
        <div className="floor-heading">
          <h2>{name}</h2>
          <span className="floor-caption">
            {filter ? 'Puncte afișate ' + list.length : 'Ocupare ' + list.filter(p => p.visit).length + '/' + list.length}
            {' · '}{people(guests)}
          </span>
        </div>
        <div className="floor-grid">
          {list.map(point => <PointCard key={point.id} {...{ point, admin, working, show }}
            requested={requested.has(point.id)} person={byId.get(point.visit?.assignee ?? '')} />)}
        </div>
      </section>
    })}
  </div>

  return <>
    {points.length ? plan : intro}
    {panel && dialog(panel)}
  </>
}

export function FloorPlan(props: WorkspaceProps) {
  return <Floor key={props.slug} {...props} />
}
