import type { Door, Level, Wall, XY } from './types'
import { bounds, edges, extent, length, pointAt } from './geometry'

export const metres = (cm: number) => (cm / 100).toLocaleString('ro-RO', { maximumFractionDigits: 2 }) + ' m'
const pair = (p: XY) => p.x + ',' + p.y

export function Shell({ level, grid, scale, children }: {
  level: Level, grid: string, scale: number, children?: React.ReactNode
}) {
  const box = bounds(level.outline)
  const frame = extent(level)
  const inset = 24 / scale
  const gridUnit = scale >= .28 ? 50 : scale >= .1 ? 100 : 500
  const shape = level.outline.map(pair).join(' ')
  return <>
    <defs>
      <pattern id={grid} width={gridUnit} height={gridUnit} patternUnits="userSpaceOnUse" x={box.x} y={box.y}>
        <path d={'M0 ' + gridUnit + 'V0H' + gridUnit} fill="none" stroke="var(--dv-divider)" strokeWidth={1.2 / scale} />
      </pattern>
    </defs>
    <polygon points={shape} fill="var(--dv-surface)" />
    <polygon points={shape} fill={'url(#' + grid + ')'} />
    {children}
    <polygon points={shape} fill="none" stroke="var(--dv-ink)" strokeWidth={5 / scale} strokeLinejoin="round" />
    <g className="map-measures" fontSize={13 / scale}>
      <text x={box.x + box.width / 2} y={frame.y - inset}>{metres(box.width)}</text>
      <text transform={'translate(' + (frame.x - inset) + ' ' + (box.y + box.height / 2) + ') rotate(-90)'}>{metres(box.height)}</text>
      <path d={'M' + (frame.x - inset / 2) + ' ' + box.y + 'h' + -inset +
        'M' + (frame.x - inset / 2) + ' ' + (box.y + box.height) + 'h' + -inset +
        'M' + box.x + ' ' + (frame.y - inset / 2) + 'v' + -inset +
        'M' + (box.x + box.width) + ' ' + (frame.y - inset / 2) + 'v' + -inset}
        stroke="var(--dv-border)" strokeWidth={1 / scale} />
    </g>
  </>
}

export function DoorSymbol({ door, wall, scale, selected }: {
  door: Door, wall: Wall, scale: number, selected: boolean
}) {
  const start = pointAt(wall, door.offset)
  const angle = Math.atan2(wall.b.y - wall.a.y, wall.b.x - wall.a.x) * 180 / Math.PI
  const size = door.width
  const transform = 'translate(' + pair(start) + ') rotate(' + angle + ')' +
    (door.flip ? ' translate(' + size + ',0) scale(-1,1)' : '')
  return <g transform={transform} strokeWidth={2 / scale} fill="none">
    <path d={'M0 0 H' + size} stroke="white" strokeWidth={7 / scale} />
    <path d={'M0 ' + size + ' A' + size + ' ' + size + ' 0 0 0 ' + size + ' 0'}
      stroke="var(--dv-muted)" strokeDasharray={4 / scale} strokeWidth={1.3 / scale} />
    <path d={'M0 0 V' + size} stroke="var(--dv-ink)" strokeWidth={3 / scale} />
    <path d={'M0 0 H' + size} stroke="var(--dv-action)" strokeWidth={(selected ? 5 : 2) / scale} />
    <path d={'M0 0 H' + size} stroke="transparent" strokeWidth={26 / scale} />
  </g>
}

export function OutlineHandles({ level, scale, chosen, add, grab, keyboard }: {
  level: Level, scale: number, chosen?: number, add: (i: number) => void,
  grab: (event: React.PointerEvent<SVGGElement>, i: number) => void,
  keyboard: (event: React.KeyboardEvent<SVGGElement>, i: number) => void,
}) {
  return <>{edges(level).slice(0, level.outline.length).map((edge, i) => {
    const mid = pointAt(edge, length(edge) / 2)
    return <g key={i}>
      {level.outline.length < 64 && length(edge) >= 60 && <g className="map-add-corner"
        role="button" aria-label={'Adaugă colț pe latura ' + (i + 1)} tabIndex={0}
        transform={'translate(' + pair(mid) + ') scale(' + 1 / scale + ')'}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); add(i) } }}
        onClick={e => { e.stopPropagation(); add(i) }}>
        <circle r="14" fill="transparent" />
        <circle r="8" fill="white" stroke="var(--dv-action)" />
        <path d="M-4 0H4 M0 -4V4" stroke="var(--dv-action)" strokeWidth="1.5" />
      </g>}
      <g className="map-grab" role="button" tabIndex={0} aria-label={'Colțul ' + (i + 1)}
        onKeyDown={e => keyboard(e, i)} onPointerDown={e => grab(e, i)}>
        <circle cx={edge.a.x} cy={edge.a.y} r={16 / scale} fill="transparent" />
        <circle cx={edge.a.x} cy={edge.a.y} r={7 / scale} strokeWidth={2 / scale}
          fill={chosen === i ? 'var(--dv-lime)' : 'white'} stroke="var(--dv-action)" />
      </g>
    </g>
  })}</>
}
