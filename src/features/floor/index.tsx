import { useState } from 'react'
import { Check, LayoutDashboard, List, Pencil, Plus } from 'lucide-react'
import serviceArt from '../../../brand/assets/servire.svg'
import { Dialog } from '../../shared/ui/Dialog'
import type { WorkspaceProps } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import { QRDialog } from '../qr/QRDialog'
import { MediaThumbnails } from '../media'
import { PointCard, type Panel } from './PointCard'
import { PointEditor } from './PointEditor'
import { StartVisit, VisitDialog } from './VisitDialog'
import { groupedPoints, nextBookings, people } from './model'
import { usePlan } from './layout/usePlan'
import { MapView } from './layout/MapView'
import './floor.css'

function Floor(props: WorkspaceProps) {
  const { slug, board, refresh } = props
  const layout = usePlan(props)
  const [list, setList] = useState(false)
  const [mediaRevision, setMediaRevision] = useState(0)
  const editing = !!layout.draft
  const configured = !!layout.saved?.plan.levels.length
  const drawing = layout.draft?.plan ?? layout.saved?.plan
  const showMap = editing || (!list && configured)
  const [levelId, setLevelId] = useState('')
  const [selected, setZone] = useState('')
  const [filter, setFilter] = useState('')
  const { points, staff, requests } = board
  const [target] = useState(() => new URLSearchParams(location.hash.split('?')[1]).get('vizita'))
  const [panel, show] = useState<Panel | undefined>(() => {
    const point = points.find(p => p.id === target)
    if (point?.visit) return { kind: 'visit', id: point.id, visitId: point.visit.id }
  })
  const activeLevel = levelId || (target && drawing?.levels.find(l => l.items.some(i => i.pointId === target))?.id) || ''
  const admin = can(board, 'layout')
  const mine = staff.find(person => person.mine)
  const working = can(board, 'service') && (board.staff_role === 'owner' || !!mine?.shift_since)
  const zones = [...new Set(points.map(p => p.zone))].sort((a, b) => a.localeCompare(b, 'ro', { numeric: true }))
  const zone = zones.includes(selected) ? selected : ''
  const bookings = nextBookings(board.bookings)
  const groups = groupedPoints(points, bookings, zone, filter, mine?.id)
  const requested = new Set(requests.map(request => request.point_id))
  const byId = new Map(staff.map(person => [person.id, person]))
  const close = () => show(undefined)

  function dialog(view: Panel) {
    const point = view.kind === 'new' ? undefined : points.find(p => p.id === view.id)
    if (admin && (view.kind === 'new' || (view.kind === 'edit' && point))) {
      return <PointEditor {...{ slug, point, points, zone, zones, refresh, close }} editingPlan={editing}
        requested={!!point && requested.has(point.id)}
        saved={area => { setMediaRevision(value => value + 1); if (zone) setZone(area); setFilter(''); close() }} />
    }
    if (point && view.kind === 'qr') return <QRDialog name={point.label} pointId={point.id} slug={slug} close={close} />
    if (point && working && view.kind === 'open' && !point.visit) {
      return <StartVisit {...{ point, refresh, close }} opened={visitId => {
        setFilter('')
        show({ kind: 'visit', id: point.id, visitId, openedFrom: point })
      }} />
    }
    if (point?.visit && view.kind === 'visit' && point.visit.id === view.visitId) {
      return <VisitDialog key={point.visit.assignee} label={point.label} seats={point.seats} visit={point.visit}
        requested={requested.has(point.id)} {...{ staff, working, refresh, close }} />
    }
    const waiting = point && view.kind === 'visit' && view.openedFrom === point
    return <Dialog close={close}>
      <h2 id="dialog-title">{waiting ? 'Vizită deschisă' : 'Punctul s-a schimbat'}</h2>
      <p role="status">{waiting ? 'Se actualizează PIN-ul pentru oaspeți.' : 'Verifică starea punctului în planul locației.'}</p>
      <button className="dv-secondary" onClick={() => { refresh(); if (!waiting) close() }}>Actualizează</button>
    </Dialog>
  }

  const add = admin && <button className="primary" onClick={() => show({ kind: 'new' })}><Plus />Adaugă punct</button>
  function begin(resume = false) {
    setList(false)
    layout.edit(resume)
  }

  function cancel() {
    if ((layout.dirty || layout.parked) && !window.confirm('Renunți la modificările nesalvate ale planului?')) return
    layout.discard()
  }

  const edit = admin && !layout.parked && <button className="primary" onClick={() => begin()} disabled={!layout.saved}>
    <Pencil />{configured ? 'Editează planul' : 'Creează planul'}
  </button>
  const intro = <div className="floor-intro">
    <section className="floor-scene">
      <div>
        <h2>{admin ? 'Configurează locația' : 'Locația e încă goală'}</h2>
        <p>{admin
          ? 'Delimitează restaurantul, cazarea și terasa. Așază mesele și camerele pe fiecare nivel.'
          : 'Punctele de servire apar aici când le adaugă administratorul.'}</p>
      </div>
      {edit}
      <img src={serviceArt} alt="" width="256" height="288" />
    </section>
  </div>

  const cards = <div className="dv-section">
    <div className="dv-tools floor-filters">
      <select aria-label="Zonă" value={zone} onChange={event => setZone(event.target.value)}>
        <option value="">Toate zonele</option>
        {zones.map(name => <option key={name}>{name}</option>)}
      </select>
      {can(board, 'service') && <select aria-label="Puncte de servire" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">Toate punctele</option>
        <option value="free">Libere</option>
        <option value="busy">Ocupate</option>
        <option value="reserved">Rezervate acum</option>
        {mine && <option value="mine">În grija mea</option>}
      </select>}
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
            service={can(board, 'service')} reservations={can(board, 'reservations')}
            booking={bookings.get(point.id)}
            requested={requested.has(point.id)} person={byId.get(point.visit?.assignee ?? '')} />)}
        </div>
      </section>
    })}
  </div>

  return <>
    <div className="floor-location">
      {layout.loadingError && <p className="error" role="alert">{layout.loadingError}{' '}
        <button className="text-button" onClick={layout.retry}>Reîncearcă</button>
      </p>}
      {layout.parked && !editing && <div className="dv-tools map-draft">
        <p>Ai un plan nesalvat în această filă.</p>
        <button className="back" disabled={!layout.saved} onClick={() => begin(true)}>Continuă editarea</button>
        <button className="back" onClick={cancel}>Renunță</button>
      </div>}
      {editing ? <div className="floor-mode">
        <strong>Editezi planul</strong>
        <button className="back" disabled={layout.saving} onClick={cancel}>Anulează</button>
        <button className="primary" disabled={layout.saving || layout.draft?.revision !== layout.saved?.revision}
          onClick={layout.save}><Check />{layout.saving ? 'Se salvează…' : 'Salvează planul'}</button>
      </div> : (points.length > 0 || configured) && <div className="floor-mode">
        {configured && <div className="map-toggle">
          <button aria-pressed={showMap} onClick={() => setList(false)}><LayoutDashboard />Plan</button>
          <button aria-pressed={!showMap} onClick={() => setList(true)}><List />Listă</button>
        </div>}
        {showMap && admin && <button className="back" onClick={() => show({ kind: 'new' })}><Plus />Adaugă punct</button>}
        {edit}
      </div>}
      {layout.error && <p role="alert" className="error">{layout.error}</p>}
      {editing && layout.draft?.revision !== layout.saved?.revision && <p className="error" role="alert">
        Un alt dispozitiv a actualizat planul. Schița ta rămâne în această filă. Anulează editarea pentru a vedea ultima versiune.
      </p>}
      {layout.notice && !editing && <p className="floor-confirmed" role="status">{layout.notice}</p>}
      {drawing && showMap
        ? <MapView key={String(editing)} {...{ board, bookings, working, show }} plan={drawing} state={layout}
          active={activeLevel} setActive={setLevelId} list={() => setList(true)} />
        : points.length ? <MediaThumbnails slug={slug} kind="point" revision={mediaRevision}>{cards}</MediaThumbnails> : intro}
    </div>
    {panel && dialog(panel)}
  </>
}

export function FloorPlan(props: WorkspaceProps) {
  return <Floor key={props.slug} {...props} />
}
