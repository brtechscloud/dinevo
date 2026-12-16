import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Users } from 'lucide-react'
import type { Board, Point } from '../../../shared/workspace'
import { can } from '../../../shared/permissions'
import { PointCard, type Panel } from '../PointCard'
import { occupancy, type Booking } from '../model'
import { Inspector } from './Inspector'
import { LandmarkTray } from './LandmarkTray'
import { PlanCanvas } from './PlanCanvas'
import { PlanTools, PointTray } from './PlanTools'
import { Levels } from './Levels'
import { bounds, findSpace } from './geometry'
import { landmarkLimit, makeLandmark } from './landmarks'
import { area, placement } from './model'
import type { Landmark, Level, Plan, Selection, Tool, XY } from './types'
import type { PlanState } from './usePlan'
import './map.css'

type Props = {
  plan: Plan
  active: string
  setActive: (id: string) => void
  state: PlanState
  board: Board
  bookings: Map<string, Booking>
  working: boolean
  show: (panel: Panel) => void
  list: () => void
}

function Overview({ level, points, bookings, select }: {
  level: Level, points: Point[], bookings: Map<string, Booking>, select: (part: Selection) => void
}) {
  const occupied = points.filter(p => p.visit)
  const guests = occupied.reduce((n, p) => n + p.visit!.party_size, 0)
  const seats = points.reduce((n, p) => n + p.seats, 0)
  const reserved = points.filter(p => occupancy(p, bookings.get(p.id)).state === 'reserved')
  return <section className="map-overview">
    <h2>{level.name}</h2>
    <p>{area(level)} · {points.length === 1 ? '1 punct' : points.length + ' puncte'}</p>
    <div className="map-occupancy">
      <strong><Users />{guests} / {seats} locuri ocupate</strong>
      <meter min={0} max={seats || 1} value={guests} aria-label="Locuri ocupate" />
    </div>
    <dl className="map-stats">
      <div><dt>Libere</dt><dd>{points.length - occupied.length - reserved.length}</dd></div>
      <div><dt>Ocupate</dt><dd>{occupied.length}</dd></div>
      <div><dt>Rezervate acum</dt><dd>{reserved.length}</dd></div>
    </dl>
    <div className="map-directory">
      {points.map(p => <button key={p.id} onClick={() => select({kind: 'item', id: p.id})}>
        <span className={'floor-' + occupancy(p, bookings.get(p.id)).state}>{p.label}</span>
        {bookings.has(p.id) && <CalendarDays aria-label="Rezervare în 24 h" />}
        <span>{p.visit?.party_size ?? 0}/{p.seats}</span>
      </button>)}
    </div>
  </section>
}

export function MapView({ plan, state, board, bookings, working, show, list, active, setActive }: Props) {
  const [selection, select] = useState<Selection>()
  const details = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const [tool, setTool] = useState<Tool>('select')
  const [error, setError] = useState('')
  const { spaces, levels } = plan
  const editing = !!state.draft
  const level = levels.find(l => l.id === active) ?? levels[0]
  const space = spaces.find(s => s.id === level.spaceId)!
  const placed = new Set(levels.flatMap(l => l.items.map(i => i.pointId)))
  const onLevel = new Set(level.items.map(i => i.pointId))
  const unplaced = board.points.filter(p => !placed.has(p.id))
  const current = board.points.filter(p => onLevel.has(p.id))
  const chosen = selection?.kind === 'item' ? current.find(p => p.id === selection.id) : undefined

  useEffect(() => {
    if (!editing && details.current && canvas.current &&
        details.current.offsetTop >= canvas.current.offsetTop + canvas.current.offsetHeight) {
      details.current.scrollIntoView({ block: 'nearest' })
    }
  }, [chosen?.id, editing])

  function update(next: Level) {
    setError('')
    state.change({ ...plan, levels: levels.map(l => l.id === next.id ? next : l) })
  }

  function choose(mode: Tool) {
    setTool(mode)
    select(undefined)
    setError('')
  }

  function place(point: Point, xy?: XY) {
    if (placed.has(point.id) || !editing) return
    const base = placement(point)
    const item = xy ? { ...base, ...xy } : findSpace(level, base)
    if (!item) return setError('Nu e suficient spațiu liber pentru ' + point.label + '. Mărește nivelul sau mută un punct.')
    update({ ...level, items: [...level.items, item] })
    setTool('select')
    select({ kind: 'item', id: point.id })
  }

  function addLandmark(kind: Landmark['kind'], xy?: XY) {
    const marks = level.landmarks ?? []
    if (!editing || marks.length >= landmarkLimit) return
    const mark = makeLandmark(kind, bounds(level.outline), marks, xy)
    update({ ...level, landmarks: [...marks, mark] })
    select({ kind: 'landmark', index: marks.length })
  }

  return <div className="map-work" inert={state.saving} onKeyDown={e => {
    if (e.key === 'Escape' && !(e.target as HTMLElement).closest('dialog')) choose('select')
  }}>
    <Levels {...{ space, level, plan, editing }} change={state.change}
      focus={id => { setActive(id); choose('select') }} />
    <div className="map-layout">
      <div className="map-board" ref={canvas}>
        {editing && <PlanTools {...{ state, level, tool, choose }} />}
        {editing && tool === 'landmark' && <LandmarkTray {...{ level, selection, select, addLandmark }} />}
        <PlanCanvas key={level.id + String(editing)} {...{ board, bookings, level, editing, selection, tool, select, update, place, addLandmark }}
          finishTool={() => setTool('select')} />
        {error && <p className="error" role="alert">{error}</p>}
        {editing
          ? tool !== 'landmark' && <PointTray points={unplaced} place={place} add={() => show({ kind: 'new' })} />
          : !!unplaced.length && <button className="back" onClick={list}>Puncte fără poziție în plan · {unplaced.length}</button>}
      </div>
      {editing ? <div className="map-properties">
        <Inspector {...{ space, level, selection, select, update }} points={board.points}
          updateSpace={next => state.change({ ...plan, spaces: spaces.map(s => s.id === next.id ? next : s) })}
          editPoint={id => show({ kind: 'edit', id })} />
      </div> : chosen ? <div className="map-details" ref={details}>
        <button className="back" onClick={() => {
          select(undefined)
          canvas.current?.scrollIntoView({ block: 'nearest' })
        }}>Înapoi la nivel</button>
        <PointCard point={chosen} admin={can(board, 'layout')} working={working} show={show}
          service={can(board, 'service')} reservations={can(board, 'reservations')}
          requested={board.requests.some(r => r.point_id === chosen.id)}
          booking={bookings.get(chosen.id)}
          person={board.staff.find(s => s.id === chosen.visit?.assignee)} />
      </div> : <Overview level={level} points={current} bookings={bookings} select={select} />}
    </div>
  </div>
}
