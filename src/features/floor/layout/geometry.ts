import type { Door, Level, Placement, Wall, XY } from './types'
import { validLandmarks } from './landmarks'

export function bounds(points: XY[]) {
  if (!points.length) return { x: 0, y: 0, width: 0, height: 0 }
  let { x, y } = points[0]
  let right = x
  let bottom = y
  for (const point of points) {
    x = Math.min(x, point.x)
    y = Math.min(y, point.y)
    right = Math.max(right, point.x)
    bottom = Math.max(bottom, point.y)
  }
  return { x, y, width: right - x, height: bottom - y }
}

// Include exterior context in the viewport, never in the usable floor area.
export function extent({ outline, landmarks = [] }: Pick<Level, 'outline' | 'landmarks'>) {
  return bounds(outline.concat(landmarks.flatMap(({ x, y, width, height }) => [
    { x: x - width / 2, y: y - height / 2 }, { x: x + width / 2, y: y + height / 2 },
  ])))
}

function perimeter(points: XY[]): Wall[] {
  return points.map((a, i) => ({ a, b: points[(i + 1) % points.length] }))
}

export function edges(level: Level): Wall[] {
  return perimeter(level.outline).concat(level.walls)
}

export function length({ a, b }: Wall) {
  return Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2)
}

export function pointAt(wall: Wall, offset: number): XY {
  const { a, b } = wall
  const distance = length(wall)
  const t = distance ? offset / distance : 0
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
}

export function closestEdge(level: Level, position: XY, width: number) {
  if (width <= 0) return null
  let best: { edge: number, offset: number } | null = null
  let nearest = Infinity
  const segments = edges(level)
  for (const [edge, wall] of segments.entries()) {
    const { a, b } = wall
    const size = length(wall)
    if (size < width) continue
    const projection = ((position.x - a.x) * (b.x - a.x) + (position.y - a.y) * (b.y - a.y)) / size
    const along = Math.max(0, Math.min(projection, size))
    const point = pointAt(wall, along)
    const distance = Math.hypot(position.x - point.x, position.y - point.y)
    if (distance < nearest) {
      nearest = distance
      best = { edge, offset: Math.max(0, Math.min(Math.round(along - width / 2), Math.floor(size - width))) }
    }
  }
  return best
}

function side({ a, b }: Wall, p: XY) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
}

function onSegment(wall: Wall, p: XY) {
  const { a, b } = wall
  return side(wall, p) === 0 && (p.x - a.x) * (p.x - b.x) <= 0 && (p.y - a.y) * (p.y - b.y) <= 0
}

function crosses(u: Wall, v: Wall) {
  return side(u, v.a) * side(u, v.b) < 0 && side(v, u.a) * side(v, u.b) < 0
}

function simpleOutline(outline: Wall[]) {
  for (const [i, wall] of outline.entries()) {
    const next = outline[(i + 1) % outline.length]
    // Consecutive sides can be collinear but cannot double back.
    if (onSegment(wall, next.b) || onSegment(next, wall.a)) return false
    for (let j = i + 2; j < outline.length; j++) {
      if (i === 0 && j === outline.length - 1) continue
      const other = outline[j]
      if (crosses(wall, other) || onSegment(wall, other.a) || onSegment(wall, other.b)
        || onSegment(other, wall.a) || onSegment(other, wall.b)) return false
    }
  }
  return true
}

function inside(outline: Wall[], point: XY) {
  let odd = false
  for (const wall of outline) {
    const { a, b } = wall
    if (onSegment(wall, point)) return true
    if ((a.y > point.y) !== (b.y > point.y) && (side(wall, point) > 0) === (b.y > a.y)) odd = !odd
  }
  return odd
}

function wallInside(outline: Wall[], wall: Wall) {
  // A segment can leave a concave room through a vertex without crossing
  // the interior of a side. Check each interval between such vertices.
  const cuts = [wall.a, wall.b]
  for (const edge of outline) {
    if (crosses(wall, edge)) return false
    if (onSegment(wall, edge.a)) cuts.push(edge.a)
  }
  cuts.sort((p, q) => p.x - q.x || p.y - q.y)
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1]
    const b = cuts[i]
    if (!inside(outline, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })) return false
  }
  return true
}

function coversCrossing(door: Door, wall: Wall, other: Wall) {
  const start = side(other, wall.a)
  const offset = length(wall) * start / (start - side(other, wall.b))
  return offset > door.offset + 1e-8 && offset < door.offset + door.width - 1e-8
}

function doorsOverlap(a: Door, b: Door, segments: Wall[]) {
  if (a.edge === b.edge) return a.offset < b.offset + b.width && b.offset < a.offset + a.width
  const u = segments[a.edge]
  const v = segments[b.edge]
  if (crosses(u, v)) return coversCrossing(a, u, v) && coversCrossing(b, v, u)
  if (side(u, v.a) !== 0 || side(u, v.b) !== 0) return false
  // Collinear partitions may have opposite drawing directions.
  const p = pointAt(u, a.offset + a.width / 2)
  const q = pointAt(v, b.offset + b.width / 2)
  return Math.hypot(p.x - q.x, p.y - q.y) < (a.width + b.width) / 2 - 1e-8
}

function doorError(doors: Door[], segments: Wall[]) {
  for (const [i, door] of doors.entries()) {
    const wall = segments[door.edge]
    if (!wall || door.width <= 0 || door.offset < 0 || door.offset + door.width > length(wall)) {
      return 'Așază fiecare ușă integral pe o latură sau pe un perete.'
    }
    for (let j = 0; j < i; j++) {
      if (doorsOverlap(door, doors[j], segments)) return 'Mută ușile care se suprapun.'
    }
  }
  return ''
}

// Distances on a unit ellipse are squared. Exclude a tiny rounding margin
// so that exact tangencies remain valid after scaling to the unit circle.
const tangent = 1 - 1e-10

function cutsItem(wall: Wall, item: Placement) {
  const { a, b } = wall
  const rx = item.width / 2
  const ry = item.height / 2
  if (Math.max(a.x, b.x) <= item.x - rx || Math.min(a.x, b.x) >= item.x + rx
    || Math.max(a.y, b.y) <= item.y - ry || Math.min(a.y, b.y) >= item.y + ry) return false
  if (!item.round) {
    // The box axes were tested above. Its projection onto the segment
    // normal is the last separating axis for a rectangle and a segment.
    return Math.abs(side(wall, item)) < rx * Math.abs(b.y - a.y) + ry * Math.abs(b.x - a.x)
  }
  const x = (a.x - item.x) / rx
  const y = (a.y - item.y) / ry
  const dx = (b.x - a.x) / rx
  const dy = (b.y - a.y) / ry
  const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy)))
  return (x + t * dx) ** 2 + (y + t * dy) ** 2 < tangent
}

function overlaps(a: Placement, b: Placement) {
  const dx = Math.abs(b.x - a.x)
  const dy = Math.abs(b.y - a.y)
  const w = (a.width + b.width) / 2
  const h = (a.height + b.height) / 2
  if (dx >= w || dy >= h) return false
  if (!a.round && !b.round) return true
  if (a.round !== b.round) {
    const [oval, box] = a.round ? [a, b] : [b, a]
    const x = Math.max(0, dx - box.width / 2) / (oval.width / 2)
    const y = Math.max(0, dy - box.height / 2) / (oval.height / 2)
    return x * x + y * y < tangent
  }
  if (a.width * b.height === b.width * a.height) return (dx / w) ** 2 + (dy / h) ** 2 < tangent

  // Different aspect ratios: maximize the concave Perram–Wertheim
  // contact function. A value of one means external tangency.
  const contact = (t: number) => 4 * t * (1 - t) * (
    dx ** 2 / ((1 - t) * a.width ** 2 + t * b.width ** 2)
    + dy ** 2 / ((1 - t) * a.height ** 2 + t * b.height ** 2)
  )
  let lo = 0
  let hi = 1
  for (let i = 0; i < 50; i++) {
    const step = (hi - lo) / 3
    const left = contact(lo + step)
    const right = contact(hi - step)
    if (Math.max(left, right) >= tangent) return false
    if (left < right) lo += step
    else hi -= step
  }
  return true
}

function positionError(item: Placement, outline: Wall[], walls: Wall[]) {
  if (item.width <= 0 || item.height <= 0) return 'Corectează dimensiunile punctelor marcate.'
  // For a connected footprint its centre must be inside and no boundary
  // may enter its interior. Corner-only checks miss concave cutouts.
  if (!inside(outline, item) || outline.some(edge => cutsItem(edge, item))) {
    return 'Mută punctele marcate în interiorul conturului.'
  }
  if (walls.some(wall => cutsItem(wall, item))) return 'Îndepărtează punctele marcate de pereții interiori.'
  return ''
}

export function validateLevel(level: Level) {
  const invalidItems = new Set<string>()
  if (!validLandmarks(level.landmarks)) {
    return { message: 'Verifică poziția și dimensiunile reperelor de pe nivel.', invalidItems }
  }
  const outline = perimeter(level.outline)
  const segments = outline.concat(level.walls)
  const { width, height } = bounds(level.outline)
  if (outline.length < 3) return { message: 'Adaugă cel puțin trei colțuri pentru a închide conturul.', invalidItems }
  if (segments.some(wall => length(wall) < 30)) {
    return { message: 'Fiecare latură și fiecare perete trebuie să aibă cel puțin 30 cm.', invalidItems }
  }
  if (Math.min(width, height) < 200 || Math.max(width, height) > 100000) {
    return { message: 'Lățimea și lungimea nivelului trebuie să fie între 2 și 1.000 m.', invalidItems }
  }
  if (!simpleOutline(outline)) {
    return { message: 'Redesenează conturul fără laturi încrucișate sau suprapuse.', invalidItems }
  }
  let message: string = level.walls.some(wall => !wallInside(outline, wall))
    ? 'Mută pereții interiori în limitele conturului.' : doorError(level.doors, segments)
  for (const [i, item] of level.items.entries()) {
    const error = positionError(item, outline, level.walls)
    if (error) {
      invalidItems.add(item.pointId)
      message ||= error
    }
    for (let j = 0; j < i; j++) {
      const other = level.items[j]
      if (overlaps(item, other)) {
        invalidItems.add(item.pointId)
        invalidItems.add(other.pointId)
        message ||= 'Separă punctele de servire care se suprapun.'
      }
    }
  }
  return { message, invalidItems }
}

function grid(start: number, size: number, extent: number, margin: number) {
  const first = start + Math.ceil(extent / 2) + margin
  const last = start + size - Math.ceil(extent / 2) - margin
  const step = Math.max(margin ? extent + 2 * margin : 10, Math.ceil(size / 150))
  const positions: number[] = []
  for (let p = first; p < last; p += step) positions.push(p)
  if (first <= last) positions.push(last)
  return positions
}

export function findSpace(level: Level, item: Placement): Placement | null {
  const outline = perimeter(level.outline)
  if (outline.length < 3 || item.width <= 0 || item.height <= 0) return null
  const box = bounds(level.outline)
  const others = level.items.filter(other => other.pointId !== item.pointId)
  // Prefer spaced rows, then try a finer grid right up to the walls.
  for (const margin of [30, 0]) {
    const xs = grid(box.x, box.width, item.width, margin)
    const ys = grid(box.y, box.height, item.height, margin)
    for (const y of ys) {
      for (const x of xs) {
        const candidate = { ...item, x, y }
        if (!positionError(candidate, outline, level.walls) && !others.some(o => overlaps(o, candidate))) {
          return candidate
        }
      }
    }
  }
  return null
}
