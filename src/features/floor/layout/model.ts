import { newId } from '../../../shared/id'
import type { Point } from '../../../shared/workspace'
import { bounds, edges, findSpace, length, validateLevel } from './geometry'
import { positionLandmark } from './landmarks'
import type { Level, Placement, Plan, Selection, Space, XY } from './types'

export const spaceKinds = {
  restaurant: 'Restaurant', lodging: 'Cazare', bar: 'Bar',
  terrace: 'Terasă', events: 'Evenimente', other: 'Alt spațiu',
}

export function newLevel(spaceId: string, name: string): Level {
  return {
    id: newId(), spaceId, name,
    outline: [{x: 0, y: 0}, {x: 1200, y: 0}, {x: 1200, y: 800}, {x: 0, y: 800}],
    doors: [], walls: [], items: [],
  }
}

export function placement(point: Point): Placement {
  const size = point.kind === 'room' ? [340, 300]
    : point.kind === 'bar' ? [Math.min(500, 140 + point.seats * 30), 100]
      : [Math.min(360, 100 + 30 * Math.ceil(point.seats / 2)), 120]
  return { pointId: point.id, x: 0, y: 0, width: size[0], height: size[1], round: false }
}

// A proposed arrangement only. The existing points and their QR codes remain untouched.
export function initialPlan(points: Point[]): Plan {
  const spaces: Space[] = []
  const levels: Level[] = []
  const hasRooms = points.some(p => p.kind === 'room')
  const groups: Space['kind'][] = []
  if (!hasRooms || points.some(p => p.kind !== 'room')) {
    groups.push(points.length && points.every(p => p.kind === 'bar') ? 'bar' : 'restaurant')
  }
  if (hasRooms) groups.push('lodging')
  for (const kind of groups) {
    const space = { id: newId(), kind, name: spaceKinds[kind] }
    spaces.push(space)
    const level = newLevel(space.id, 'Parter')
    const candidates = points.filter(p => (p.kind === 'room') === (kind === 'lodging'))
    for (const point of candidates) {
      const spot = findSpace(level, placement(point))
      if (!spot) break
      level.items.push(spot)
    }
    levels.push(level)
  }
  return { spaces, levels }
}

export function resizeLevel(level: Level, width: number, height: number): Level {
  const box = bounds(level.outline)
  if (box.width === 0 || box.height === 0) return level
  const transform = (p: XY) => ({
    x: Math.round((p.x - box.x) * width / box.width),
    y: Math.round((p.y - box.y) * height / box.height),
  })
  // An exterior landmark keeps its distance from the nearest outer edge.
  const follow = (offset: number, before: number, after: number) =>
    offset < 0 ? offset : offset > before ? after + offset - before : Math.round(offset * after / before)
  const scaled = {
    ...level, outline: level.outline.map(transform),
    landmarks: level.landmarks?.map(mark => positionLandmark(mark, {
      x: follow(mark.x - box.x, box.width, width), y: follow(mark.y - box.y, box.height, height),
    })),
    walls: level.walls.map(wall => ({ a: transform(wall.a), b: transform(wall.b) })),
    items: level.items.map(item => ({ ...item, ...transform(item) })),
  }
  const old = edges(level)
  const next = edges(scaled)
  scaled.doors = level.doors.map(d => {
    const span = length(next[d.edge]) - d.width
    const ratio = d.offset / Math.max(1, length(old[d.edge]) - d.width)
    return { ...d, offset: Math.max(0, Math.round(Math.floor(span) * ratio)) }
  })
  return scaled
}

const templates = {
  rect: [[0,0],[1,0],[1,1],[0,1]],
  L: [[0,0],[.6,0],[.6,.45],[1,.45],[1,1],[0,1]],
  U: [[0,0],[.3,0],[.3,.55],[.7,.55],[.7,0],[1,0],[1,1],[0,1]],
  T: [[0,0],[1,0],[1,.4],[.7,.4],[.7,1],[.3,1],[.3,.4],[0,.4]],
}

export function applyShape(level: Level, shape: keyof typeof templates): Level {
  const box = bounds(level.outline)
  const outline = templates[shape].map(([u,v]) => ({
    x: box.x + Math.round(u * box.width), y: box.y + Math.round(v * box.height),
  }))
  const doors = level.doors.filter(d => d.edge >= level.outline.length)
    .map(d => ({ ...d, edge: d.edge - level.outline.length + outline.length }))
  return { ...level, outline, doors }
}

export function splitEdge(level: Level, index: number): Level {
  const wall = edges(level)[index]
  const middle = { x: Math.round((wall.a.x + wall.b.x) / 2), y: Math.round((wall.a.y + wall.b.y) / 2) }
  const half = Math.round(length({a: wall.a, b: middle}))
  const outline = level.outline.slice()
  outline.splice(index + 1, 0, middle)
  const doors = level.doors.map(d => {
    if (d.edge === index && d.offset >= half) return { ...d, edge: index + 1, offset: d.offset - half }
    return d.edge > index ? { ...d, edge: d.edge + 1 } : d
  })
  return { ...level, outline, doors }
}

export function removeSelected(level: Level, selection: Selection): Level {
  if (selection.kind === 'item') return { ...level, items: level.items.filter(i => i.pointId !== selection.id) }
  const { index, kind } = selection
  if (kind === 'landmark') return { ...level, landmarks: level.landmarks?.filter((_, i) => i !== index) }
  if (kind === 'door') return { ...level, doors: level.doors.filter((_, n) => n !== index) }
  if (kind === 'vertex' && level.outline.length <= 3) return level
  const cut = kind === 'vertex' ? index : index + level.outline.length
  const doors = level.doors.filter(d => d.edge !== cut).map(d => d.edge > cut ? { ...d, edge: d.edge - 1 } : d)
  return kind === 'vertex'
    ? { ...level, doors, outline: level.outline.filter((_, n) => n !== index) }
    : { ...level, doors, walls: level.walls.filter((_, n) => n !== index) }
}

export function problem(plan: Plan, points: Point[]) {
  const seen = new Set<string>()
  const existing = new Set(points.map(p => p.id))
  for (const space of plan.spaces) {
    const key = space.name.trim().toLocaleLowerCase('ro')
    if (!key || seen.has(key)) return 'Dă fiecărui spațiu un nume distinct.'
    seen.add(key)
    const levelNames = new Set<string>()
    for (const level of plan.levels.filter(l => l.spaceId === space.id)) {
      const name = level.name.trim().toLocaleLowerCase('ro')
      if (!name || levelNames.has(name)) return 'Alege nume distincte pentru nivelurile din ' + space.name + '.'
      levelNames.add(name)
      const message = validateLevel(level).message
      if (message) return space.name + ' · ' + level.name + ' — ' + message
      if (level.items.some(item => !existing.has(item.pointId))) return 'Un punct a fost șters. Reîncarcă planul echipei.'
    }
  }
  return ''
}

export function area(level: Level) {
  const vertices = level.outline
  const twice = vertices.reduce((sum, p, i) => {
    const q = vertices[(i + 1) % vertices.length]
    return sum + p.x * q.y - q.x * p.y
  }, 0)
  return (Math.abs(twice) / 20000).toLocaleString('ro-RO', { maximumFractionDigits: 1 }) + ' m²'
}
