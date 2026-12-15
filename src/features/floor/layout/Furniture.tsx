import type { Point } from '../../../shared/workspace'
import type { Placement } from './types'
import './furniture.css'

type Props = {
  item: Placement
  point: Point
  requested: boolean
  selected: boolean
  invalid: boolean
  editing: boolean
  scale: number
}

type Seat = { x: number, y: number, angle: number, width: number }
type Size = { width: number, height: number }

// Each side gets the next seat where it would leave the most room per guest.
function straightSeats({ width, height }: Size, count: number, depth: number) {
  const sides = [width, width, height, height]
  const used = [0, 0, 0, 0]
  for (let i = 0; i < count; i++) {
    const space = sides.map((length, side) => length / (used[side] + 1))
    used[space.indexOf(Math.max(...space))]++
  }
  const seats: Seat[] = []
  for (const [side, total] of used.entries()) {
    if (!total) continue
    const step = sides[side] / total
    for (let i = 0; i < total; i++) {
      const offset = (i - (total - 1) / 2) * step
      seats.push({
        x: side < 2 ? offset : (side === 2 ? width : -width) / 2,
        y: side < 2 ? (side === 0 ? -height : height) / 2 : offset,
        angle: [0, 180, 90, -90][side],
        width: Math.min(depth * 1.65, step * .8),
      })
    }
  }
  return seats
}

function roundSeats({ width, height }: Size, count: number, depth: number) {
  const size = Math.min(depth * 1.65, Math.PI * Math.min(width, height) * .8 / count)
  return Array.from({ length: count }, (_, i) => {
    const t = 2 * Math.PI * i / count
    const x = Math.sin(t)
    const y = Math.cos(t)
    return {
      x: width * x / 2, y: -height * y / 2, width: size,
      angle: Math.atan2(height * x, width * y) * 180 / Math.PI,
    }
  })
}

function Chairs({ seats, depth, occupied }: { seats: Seat[], depth: number, occupied: number }) {
  return <>{seats.map(({ x, y, angle, width }, i) =>
    <g key={i} className={i < occupied ? 'furn-sat' : 'furn-seat'}
      transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect x={-width / 2} y={-depth} width={width} height={depth * 1.4} rx={Math.min(width * .32, depth * .45)} />
      {depth > 6 && <path className="furn-seam" d={`M${-width * .3} ${-depth * .67}h${width * .6}`} />}
    </g>
  )}</>
}

function Stools({ width, height, depth, count, occupied }: Size & { depth: number, count: number, occupied: number }) {
  const step = width / count
  const r = Math.min(depth * .42, step * .4)
  return <>{Array.from({ length: count }, (_, i) =>
    <g key={i} className={i < occupied ? 'furn-sat' : 'furn-seat'}
      transform={`translate(${(i - (count - 1) / 2) * step} ${height / 2 - r})`}>
      <circle r={r} />
      {r >= 6 && <circle className="furn-seam" r={r * .66} />}
    </g>
  )}</>
}

function Top({ width, height, round, kind }: Size & { round: boolean, kind: Point['kind'] }) {
  const x = width / 2
  const y = height / 2
  if (round) return <ellipse className="furn-top" rx={x} ry={y} />
  const room = kind === 'room'
  const trim = Math.min(7, y * .24)
  const door = Math.min(36, x * .58, y * .55)
  return <>
    <rect className="furn-top" x={-x} y={-y} width={width} height={height}
      rx={Math.min(x, y) * (room ? .055 : .22)} />
    {kind === 'bar' && trim > 2 && <path className="furn-trim" d={`M${-x + trim * 1.5} ${-y + trim}H${x - trim * 1.5}`} />}
    {room && door >= 12 && <path className="furn-trim"
      d={`M${x - trim} ${y - trim}v${-door}a${door} ${door} 0 0 0 ${-door} ${door}`} />}
  </>
}

function Pictogram({ kind }: { kind: Point['kind'] }) {
  return <g className="furn-glyph">
    {kind === 'room'
      ? <path d="M2 19V9h20v10M2 16h20M4 9V5h16v4M7 9V7h3v2m4 0V7h3v2" />
      : <path d="M3 4h18l-9 10L3 4Zm4 4h10m-5 6v6m-5 0h10M15 7l4-6" />}
  </g>
}

// Use the number or initials when the whole sign would be too small to read.
function sign(label: string, width: number, font: number) {
  const words = label.trim().split(/\s+/)
  const initials = words.map(word => Array.from(word)[0]).join('').toLocaleUpperCase('ro')
  const suffix = label.match(/\d+[a-z]?$/i)?.[0]
  const short = suffix ?? (words.length > 1 ? initials : Array.from(label).slice(0, 3).join(''))
  const code = suffix ? Array.from(short).reverse() : Array.from(short)
  for (const text of [label, short, code[0]]) {
    if (!text) continue
    const em = Array.from(text).reduce((sum, c) =>
      sum + (/[ilI. ]/.test(c) ? .36 : /[MWmw]/.test(c) ? .95 : /[a-zăâîșț0-9]/.test(c) ? .64 : .85), 0)
    const size = Math.min(font, width / em)
    if (size >= 9) return { text, size, width: size * em }
  }
}

function Inscription({ point, width, height }: Size & { point: Point }) {
  const fraction = (point.visit?.party_size ?? 0) + '/' + point.seats
  const detail = Math.min(14, height * .405, width / (fraction.length * .65))
  const stacked = detail >= 8
  const inline = !stacked && width >= 55 && height >= 10
  const fractionWidth = inline ? fraction.length * 6 + 6 : 0
  const hasIcon = point.kind !== 'table'
  const above = hasIcon && height >= 52 && width >= 32 ? Math.min(25, height * .31) : 0
  const beside = hasIcon && !above && stacked && width >= 80 ? Math.min(24, height * .86) : 0
  const gutter = beside ? beside + 5 : 0
  const font = Math.min(24, (height - above) * (stacked ? .52 : .87))
  const name = sign(point.label, width - fractionWidth - gutter, font)
  if (!name) return null
  const row = stacked ? detail + Math.min(4, height * .07) : 0
  const iconX = beside ? -Math.max(name.width, detail * fraction.length * .65) / 2 - gutter / 2 : -above / 2
  const iconY = beside ? -beside / 2 : -(name.size + row + above) / 2
  return <g className="furn-inscription">
    {above + beside > 0 && <g transform={`translate(${iconX} ${iconY}) scale(${(above + beside) / 24})`}>
      <Pictogram kind={point.kind} />
    </g>}
    <text x={(gutter - fractionWidth) / 2} y={(above - row) / 2} fontSize={name.size}>{name.text}</text>
    {(stacked || inline) && <text className="furn-count" x={inline ? (width - fractionWidth + 6) / 2 : gutter / 2}
      y={inline ? 0 : (name.size + above + row - detail) / 2} fontSize={inline ? 9 : detail}>{fraction}</text>}
  </g>
}

function Call({ width, height }: Size) {
  const radius = Math.min(11, Math.min(width, height) * .19)
  return <g className="furn-call" transform={`translate(${width / 2 - radius - 1} ${radius + 1 - height / 2})`}>
    <circle r={radius} />
    {radius >= 6 && <path className="furn-glyph" transform={`scale(${radius / 11})`}
      d="M-5 3c3-3 0-8 5-8s2 5 5 8H-5Zm5-8v-1m-1 11q1 2 2 0" />}
  </g>
}

export function Furniture({ item, point, requested, selected, invalid, editing, scale }: Props) {
  // Drawing in screen pixels keeps line weights and typography consistent at every zoom.
  const w = item.width * scale
  const h = item.height * scale
  const side = Math.min(w, h)
  const gap = Math.max(1.7, Math.min(4, side * .06))
  if (side < 8) return <circle r={3.5 / scale} stroke="var(--dv-action)"
    fill={invalid ? 'var(--dv-danger)' : point.visit ? 'var(--dv-action)' : 'white'}
    strokeWidth={(selected ? 3 : 1) / scale} />
  const bar = point.kind === 'bar'
  const table = point.kind === 'table'
  const vertical = bar && h > w
  const round = table && item.round
  const width = (vertical ? h : w) - gap * 2
  const height = (vertical ? w : h) - gap * 2
  const depth = side < 22 ? 0 : Math.min((bar ? 26 : 19) * scale, side * (bar ? .27 : .15))
  const top = {
    width: width - (table ? depth * 2 : 0),
    height: height - (table ? depth * 2 : bar ? depth : 0),
  }
  const length = bar ? width : round ? Math.PI * Math.min(top.width, top.height) : 2 * (top.width + top.height)
  const count = Math.min(point.seats, Math.max(1, Math.floor(length / Math.max(7, depth * 1.35))))
  const occupied = Math.ceil(count * (point.visit?.party_size ?? 0) / point.seats)
  const shift = bar ? -depth / 2 : 0
  const textWidth = (vertical ? top.height : top.width) * (round ? .78 : .87)
  const badgeWidth = Math.min(22, side * .38) + 2
  const reserve = requested && h < 70 && !vertical ? Math.max(0, badgeWidth - (w - textWidth) / 2) : 0
  const inset = Math.min(1.25, gap / 2)
  return <g className="furniture" transform={`scale(${1 / scale})`} data-occupied={!!point.visit}
    data-editing={editing} data-invalid={invalid} data-selected={selected}>
    <rect className="furn-bounds" x={inset - w / 2} y={inset - h / 2}
      width={w - 2 * inset} height={h - 2 * inset} rx={Math.min(10, gap * 2)} />
    <g transform={vertical ? 'rotate(-90)' : undefined}>
      {depth > 0 && table && <Chairs seats={(round ? roundSeats : straightSeats)(top, count, depth)} {...{ depth, occupied }} />}
      {depth > 0 && bar && <Stools {...{ width, height, depth, count, occupied }} />}
      <g transform={`translate(0 ${shift})`}><Top {...top} round={round} kind={point.kind} /></g>
    </g>
    <g transform={vertical ? `translate(${shift} 0)` : `translate(${-reserve / 2} ${shift})`}>
      <Inscription point={point} width={textWidth - reserve}
        height={(vertical ? top.width : top.height) * (round ? .78 : .83)} />
    </g>
    {requested && <Call width={w} height={h} />}
  </g>
}
