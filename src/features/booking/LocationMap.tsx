import { useEffect, useRef, useState } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import { DoorSymbol } from '../floor/layout/Drawing'
import { edges, extent } from '../floor/layout/geometry'
import { LandmarkIcon, LandmarkShape } from '../floor/layout/LandmarkShape'
import { landmarkNames } from '../floor/layout/landmarks'
import type { Level, Placement } from '../floor/layout/types'
import type { Candidate } from './api'
import './map.css'

type Props = {
  level: Level, points: Candidate[], chosen?: string, pick: (id: string) => void
}

function Marker({ item, point, selected, pick, scale }: {
  item: Placement, point: Candidate, selected: boolean, pick: Props['pick'], scale: number
}) {
  const { x, y, width, height, round } = item
  const { label, available, capacity } = point
  const seats = capacity === 1 ? '1 loc' : capacity + ' locuri'
  const side = Math.min(width, height)
  const compact = label.match(/\d+[a-z]?$/i)?.[0] ?? label.slice(0, 3)
  const name = label.length * 9 < width * scale ? label : compact
  const font = Math.min(15, height * scale * .56, width * scale / (name.length * .8))
  const choose = () => { if (available) pick(point.point_id) }
  return <g transform={'translate(' + x + ' ' + y + ')'} className="location-marker"
    role="button" aria-disabled={!available} aria-pressed={selected} tabIndex={available ? 0 : -1}
    aria-label={[label, seats, available ? 'disponibil' : 'indisponibil'].join(', ')}
    onClick={choose} onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose() }
    }}>
    <title>{label} · {seats}</title>
    <rect x={-width / 2} y={-height / 2} width={width} height={height}
      rx={round ? width / 2 : side * .14} ry={round ? height / 2 : side * .14}
      vectorEffect="non-scaling-stroke"/>
    {!available && <path d={'M' + -width * .3 + ' ' + height * .35 + 'l' + width * .6 + ' ' + -height * .7}
      stroke="currentColor" opacity=".55" vectorEffect="non-scaling-stroke"/>}
    {font >= 8 && <text fontSize={font / scale}>{name}</text>}
  </g>
}

export function LocationMap({ level, points, chosen, pick }: Props) {
  const viewport = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(320)
  const [zoom, setZoom] = useState(1)
  const byId = new Map(points.map(point => [point.point_id, point]))
  const landmarks = Array.from(new Set(level.landmarks?.map(mark => mark.kind)))
  const walls = edges(level)
  const outline = level.outline.map(p => p.x + ',' + p.y).join(' ')
  const box = extent(level)
  const pad = Math.max(box.width, box.height) * .045
  const w = box.width + 2 * pad
  const h = box.height + 2 * pad
  const height = Math.min(340, Math.max(175, width * h / w))
  const scale = Math.min(width / w, height / h) * zoom

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(1, entry.contentRect.width)))
    observer.observe(viewport.current!)
    return () => observer.disconnect()
  }, [])

  function resize(next: number) {
    const view = viewport.current!
    const left = (view.scrollLeft + width / 2) * next / zoom - width / 2
    const top = (view.scrollTop + height / 2) * next / zoom - height / 2
    setZoom(next)
    requestAnimationFrame(() => view.scrollTo(left, top))
  }

  return <>
    <div className="location-map" ref={viewport} style={{ height }} data-brand="dinevo.ro">
      <svg width={width * zoom} height={height * zoom} viewBox={[box.x - pad, box.y - pad, w, h].join(' ')}
        aria-label={'Plan · ' + level.name} role="group">
        <polygon points={outline} fill="var(--surface-field)"/>
        <g pointerEvents="none">
          {level.landmarks?.map((mark, i) => <LandmarkShape key={i} landmark={mark} scale={scale}/>)}
        </g>
        <g stroke="var(--ink)" strokeWidth={2 / scale} strokeLinejoin="round" fill="none">
          <polygon points={outline}/>
          {level.walls.map(({ a, b }, i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>)}
        </g>
        {level.doors.map((door, i) => walls[door.edge] &&
          <DoorSymbol key={i} door={door} wall={walls[door.edge]} scale={scale} selected={false}/>)}
        {level.items.map(item => {
          const point = byId.get(item.pointId)
          return point && <Marker key={item.pointId} item={item} point={point} scale={scale}
            selected={chosen === item.pointId} pick={pick}/>
        })}
      </svg>
    </div>
    {landmarks.length > 0 && <div className="location-symbols" data-brand="dinevo.ro">
      {landmarks.map(kind => <span key={kind}>
        <svg className="landmark-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <LandmarkIcon kind={kind}/>
        </svg>{landmarkNames[kind]}
      </span>)}
    </div>}
    <div className="location-tools">
      <div className="location-legend">
        <span>Liber</span><span>Ales</span><span>Indisponibil</span>
      </div>
      <div>
        <IconButton label="Micșorează planul" disabled={zoom === 1} onClick={() => resize(zoom / 2)}><Minus/></IconButton>
        <IconButton label="Arată tot planul" disabled={zoom === 1} onClick={() => resize(1)}><Maximize/></IconButton>
        <IconButton label="Mărește planul" disabled={zoom >= 8} onClick={() => resize(zoom * 2)}><Plus/></IconButton>
      </div>
    </div>
  </>
}
