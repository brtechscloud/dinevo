import { closestEdge } from './geometry'
import { landmarkSize, positionLandmark } from './landmarks'
import type { Level, Selection, XY } from './types'

export type Grab = { part: Selection, origin: XY, endpoint?: 'a' | 'b' | 'resize' }
const snap = (value: number, step: number) => Math.round(value / step) * step
export const toGrid = (p: XY, step = 10) => ({ x: snap(p.x, step), y: snap(p.y, step) })

export function move(level: Level, grab: Grab, cursor: XY, step: number): Level {
  const { part, origin, endpoint } = grab
  const shift = (p: XY) => toGrid({ x: p.x + cursor.x - origin.x, y: p.y + cursor.y - origin.y }, step)
  switch (part.kind) {
    case 'landmark':
      return { ...level, landmarks: level.landmarks?.map((mark, i) => {
        if (part.index !== i) return mark
        if (endpoint !== 'resize') return positionLandmark(mark, shift(mark))
        const clamp = (n: number) => Math.min(landmarkSize.max, Math.max(landmarkSize.min, snap(n, step)))
        const width = clamp(mark.width + cursor.x - origin.x)
        const height = clamp(mark.height + cursor.y - origin.y)
        return positionLandmark({ ...mark, width, height }, {
          x: mark.x + (width - mark.width) / 2,
          y: mark.y + (height - mark.height) / 2,
        })
      }) }
    case 'item':
      return { ...level, items: level.items.map(item => item.pointId === part.id ? { ...item, ...shift(item) } : item) }
    case 'vertex':
      return { ...level, outline: level.outline.map((p, i) => i === part.index ? shift(p) : p) }
    case 'door':
      return { ...level, doors: level.doors.map((door, i) => i === part.index
        ? { ...door, ...closestEdge(level, cursor, door.width) } : door) }
    case 'wall':
      return { ...level, walls: level.walls.map((wall, i) => i === part.index ? {
        a: endpoint === 'b' ? wall.a : shift(wall.a), b: endpoint === 'a' ? wall.b : shift(wall.b),
      } : wall) }
  }
}
