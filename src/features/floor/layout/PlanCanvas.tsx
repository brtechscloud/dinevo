import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import { IconButton } from '../../../shared/ui/IconButton'
import type { Board, Point } from '../../../shared/workspace'
import { occupancy, type Booking } from '../model'
import { DoorSymbol, OutlineHandles, Shell } from './Drawing'
import { Furniture } from './Furniture'
import { LandmarkShape } from './LandmarkShape'
import { landmarkKinds, landmarkNames } from './landmarks'
import { closestEdge, edges, extent, length, validateLevel } from './geometry'
import { move, toGrid, type Grab } from './movement'
import { removeSelected, splitEdge } from './model'
import type { Landmark, Level, Selection, Tool, XY } from './types'

type Props = {
  board: Board
  bookings: Map<string, Booking>
  level: Level
  editing: boolean
  selection?: Selection
  tool: Tool
  select: (part?: Selection) => void
  update: (next: Level) => void
  place: (point: Point, xy?: XY) => void
  addLandmark: (kind: Landmark['kind'], xy?: XY) => void
  finishTool: () => void
}

export function PlanCanvas({ board, bookings, level, editing, selection, tool, select, update, place, addLandmark, finishTool }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const grid = useId()
  const [available, setAvailable] = useState(700)
  const [zoom, setZoom] = useState(1)
  const [first, setFirst] = useState<XY>()
  const [cursor, setCursor] = useState<XY>()
  const [preview, setPreview] = useState<Level>()
  const grab = useRef<Grab & { pointer: number } | null>(null)
  const frame = extent(level)
  const scale = Math.max(.001, Math.min(1.7, (available - 88) / Math.max(1, frame.width),
    510 / Math.max(1, frame.height))) * zoom
  const w = Math.max(available, Math.ceil(frame.width * scale + 88))
  const h = Math.max(300, Math.ceil(frame.height * scale + 88))
  const left = frame.x - (w / scale - frame.width) / 2
  const top = frame.y - (h / scale - frame.height) / 2
  const scene = preview ?? level
  const walls = edges(scene)
  const byId = new Map(board.points.map(p => [p.id, p]))
  const requested = new Set(board.requests.map(r => r.point_id))
  const issues = editing ? validateLevel(scene) : undefined
  const drawing = editing && (tool === 'wall' || tool === 'door')
  const editMarks = editing && (tool === 'landmark' || tool === 'select')
  const activeMark = editMarks && selection?.kind === 'landmark' ? scene.landmarks?.[selection.index] : undefined
  const handleOffset = activeMark ? Math.max(0, 17 / scale - Math.min(activeMark.width, activeMark.height) / 2) : 0

  useEffect(() => {
    const observer = new ResizeObserver(entries => setAvailable(Math.max(180, Math.floor(entries[0].contentRect.width))))
    observer.observe(boxRef.current!)
    return () => observer.disconnect()
  }, [])

  useEffect(() => { setFirst(undefined); setCursor(undefined) }, [tool])

  function position(e: {clientX: number, clientY: number}): XY {
    const matrix = svg.current!.getScreenCTM()!
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    return { x: p.x, y: p.y }
  }

  function start(e: PointerEvent<SVGElement>, part: Selection, endpoint?: Grab['endpoint']) {
    if (!editing || e.button !== 0 || !e.isPrimary || drawing || grab.current) return
    e.stopPropagation()
    svg.current!.setPointerCapture(e.pointerId)
    grab.current = { part, pointer: e.pointerId, origin: position(e), endpoint }
    select(part)
  }

  function clearGrab() {
    grab.current = null
    setPreview(undefined)
  }

  function keyboard(e: KeyboardEvent<SVGGElement>, part: Selection) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      select(part)
      return
    }
    if (editMarks && part.kind === 'landmark' && e.key === 'Delete') {
      e.preventDefault()
      update(removeSelected(level, part))
      select()
      return
    }
    if (!editing || !e.key.startsWith('Arrow') || part.kind === 'door') return
    e.preventDefault()
    const step = e.shiftKey ? 50 : 10
    const x = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
    const y = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
    select(part)
    update(move(level, { part, origin: { x: 0, y: 0 } }, { x, y }, 1))
  }

  function drag(e: PointerEvent<SVGSVGElement>, end: boolean) {
    const current = grab.current
    if (!current || current.pointer !== e.pointerId) {
      if (first && !end) setCursor(toGrid(position(e)))
      return
    }
    const p = position(e)
    const moved = Math.hypot(current.origin.x - p.x, current.origin.y - p.y) * scale > 3
    const next = moved ? move(level, current, p, e.altKey ? 1 : 10) : undefined
    if (!end) return setPreview(next)
    if (next) update(next)
    clearGrab()
  }

  function draw(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || event.button !== 0) return
    if (!drawing) {
      if (!(event.target as Element).closest('.map-unit, .map-hit')) select()
      return
    }
    const point = toGrid(position(event))
    if (tool === 'wall') {
      if (!first) { setFirst(point); return }
      if (length({ a: first, b: point }) < 30) return
      update({ ...level, walls: [...level.walls, { a: first, b: point }] })
      select({ kind: 'wall', index: level.walls.length })
    } else {
      const door = closestEdge(level, point, 90)
      if (!door) return
      update({ ...level, doors: [...level.doors, { ...door, width: 90, flip: false }] })
      select({ kind: 'door', index: level.doors.length })
    }
    finishTool()
  }

  function split(i: number) {
    update(splitEdge(level, i))
    select({ kind: 'vertex', index: i + 1 })
  }

  return <section className="map-canvas" aria-label="Plan la scară">
    <div className="map-viewport" ref={boxRef}>
      <svg ref={svg} width={w} height={h} viewBox={[left, top, w / scale, h / scale].join(' ')}
        className="map-svg" data-drawing={drawing} data-editing={editing}
        aria-label={level.name} onPointerDown={draw} onPointerMove={e => drag(e, false)}
        onPointerUp={e => drag(e, true)} onPointerCancel={clearGrab} onLostPointerCapture={clearGrab}
        onDragOver={e => { if (editing) e.preventDefault() }}
        onDrop={e => {
          e.preventDefault()
          const kind = landmarkKinds.find(value => value === e.dataTransfer.getData('application/x-dinevo-landmark'))
          if (kind && editMarks) return addLandmark(kind, toGrid(position(e)))
          const point = byId.get(e.dataTransfer.getData('application/x-dinevo-point'))
          if (point && editing) place(point, toGrid(position(e)))
        }}>
        <Shell level={scene} grid={grid} scale={scale}>
          {scene.landmarks?.map((mark, index) => {
            const part: Selection = { kind: 'landmark', index }
            return <g key={index} className={editMarks ? 'map-grab' : undefined}
              role={editMarks ? 'button' : 'img'} aria-label={landmarkNames[mark.kind] + ' · ' + (index + 1)}
              aria-pressed={editMarks ? activeMark === mark : undefined} tabIndex={editMarks ? 0 : undefined}
              pointerEvents={editMarks ? 'auto' : 'none'}
              onPointerDown={event => { if (editMarks) start(event, part) }}
              onKeyDown={e => { if (editMarks) keyboard(e, part) }}>
              <LandmarkShape landmark={mark} scale={scale} />
            </g>
          })}
          {activeMark && selection && <g className="map-grab"
            transform={`translate(${activeMark.x} ${activeMark.y})`} onPointerDown={e => start(e, selection)}>
            <rect x={-activeMark.width / 2} y={-activeMark.height / 2}
              width={activeMark.width} height={activeMark.height} fill="transparent"
              stroke="var(--dv-action)" strokeWidth={2 / scale} strokeDasharray={6 / scale} />
            <g transform={`translate(${activeMark.width / 2 + handleOffset} ${activeMark.height / 2 + handleOffset}) scale(${1 / scale})`}
              onPointerDown={e => start(e, selection, 'resize')} className="landmark-resize">
              <title>Redimensionează reperul</title>
              <circle r="19" fill="transparent" />
              <circle r="10" fill="var(--dv-action)" stroke="var(--dv-white)" strokeWidth="2" />
              <path d="M-5 0v-5h5m5 5v5H0M-5-5 5 5" fill="none" stroke="var(--dv-white)" strokeWidth="1.5" />
            </g>
          </g>}
        </Shell>
        {scene.walls.map(({a,b}, i) => {
          const chosen = selection?.kind === 'wall' && selection.index === i
          const part: Selection = { kind: 'wall', index: i }
          return <g key={i} className="map-grab" onPointerDown={e => start(e, part)}
            role={editing ? 'button' : undefined} aria-label={'Peretele ' + (i + 1)}
            tabIndex={editing ? 0 : undefined} onKeyDown={e => keyboard(e, part)}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={chosen ? 'var(--dv-action)' : 'var(--dv-ink)'} strokeWidth={4 / scale} />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={20 / scale} />
            {chosen && (['a','b'] as const).map(end => <circle key={end} r={8 / scale}
              cx={scene.walls[i][end].x} cy={scene.walls[i][end].y}
              fill="var(--dv-lime)" stroke="var(--dv-action)" strokeWidth={2 / scale}
              onPointerDown={e => start(e, part, end)} />)}
          </g>
        })}
        {scene.doors.map((door, i) => walls[door.edge] && <g key={i} className="map-grab"
          role={editing ? 'button' : undefined} aria-label={'Ușa ' + (i + 1)} tabIndex={editing ? 0 : undefined}
          onKeyDown={e => keyboard(e, { kind: 'door', index: i })}
          onPointerDown={e => start(e, { kind: 'door', index: i })}>
          <DoorSymbol door={door} wall={walls[door.edge]} scale={scale}
            selected={selection?.kind === 'door' && selection.index === i} />
        </g>)}
        {/* Enlarge small tap targets underneath the furniture, so adjacent symbols stay clickable. */}
        {!editing && scene.items.map(item => Math.min(item.width, item.height) * scale < 44 &&
          <circle key={item.pointId} className="map-hit" cx={item.x} cy={item.y} r={22 / scale}
            fill="transparent" onClick={() => select({ kind: 'item', id: item.pointId })} />)}
        {scene.items.map(item => {
          const point = byId.get(item.pointId)
          if (!point) return null
          const chosen = selection?.kind === 'item' && selection.id === point.id
          const part: Selection = { kind: 'item', id: point.id }
          const booking = bookings.get(point.id)
          const label = point.label + ' · ' + occupancy(point, booking).label +
            ' · ' + (point.visit?.party_size ?? 0) + '/' + point.seats + (booking && !booking.active ? ' · Rezervare în 24 h' : '')
          return <g className="map-unit" role="button" aria-label={label} aria-pressed={chosen}
            tabIndex={0} key={point.id} transform={'translate(' + item.x + ' ' + item.y + ')'}
            onPointerDown={e => start(e, part)} onClick={() => { if (!editing) select(part) }}
            onKeyDown={e => keyboard(e, part)}>
            <title>{label}</title>
            <Furniture item={item} point={point} requested={requested.has(point.id)} selected={chosen}
              invalid={!!issues?.invalidItems.has(point.id)} editing={editing} scale={scale} />
            {booking && <path d={'M' + -item.width * .26 + ' ' + item.height * .45 + 'h' + item.width * .52}
              stroke="var(--dv-apricot)" strokeWidth={5 / scale} strokeLinecap="round"
              strokeDasharray={booking.active ? undefined : [3 / scale, 7 / scale].join(' ')} />}
          </g>
        })}
        {tool === 'outline' && editing && <OutlineHandles level={scene} scale={scale} add={split}
          chosen={selection?.kind === 'vertex' ? selection.index : undefined}
          keyboard={(e,i) => keyboard(e, { kind: 'vertex', index: i })}
          grab={(e,i) => start(e, { kind: 'vertex', index: i })} />}
        {first && <g stroke="var(--dv-action)" strokeWidth={3 / scale} fill="white">
          <circle cx={first.x} cy={first.y} r={6 / scale} />
          {cursor && <line x1={first.x} x2={cursor.x} y1={first.y} y2={cursor.y} strokeDasharray={6 / scale} />}
        </g>}
      </svg>
    </div>
    <div className="map-footer">
      <span>{drawing
        ? tool === 'door' ? 'Atinge peretele unde vrei ușa.' : first ? 'Alege capătul peretelui.' : 'Alege primul capăt al peretelui.'
        : tool === 'outline' ? 'Trage colțurile sau adaugă unul cu +.'
          : activeMark ? 'Trage reperul pentru a-l muta sau colțul albastru pentru a-l redimensiona.'
            : tool === 'landmark' ? 'Alege sau trage un reper pe plan. Îl poți așeza și în exterior.'
              : editing ? 'Grilă de poziționare · 10 cm' : 'Alege un punct pentru detalii.'}</span>
      <div>
        <IconButton label="Micșorează" disabled={zoom <= 1} onClick={() => setZoom(zoom - .5)}><Minus /></IconButton>
        <button className="map-fit" onClick={() => setZoom(1)} title="Încadrează planul"><Maximize />{zoom * 100}%</button>
        <IconButton label="Mărește" disabled={zoom >= 4} onClick={() => setZoom(zoom + .5)}><Plus /></IconButton>
      </div>
    </div>
    {issues?.message && <p className="map-issue error" role="status">{issues.message}</p>}
  </section>
}
