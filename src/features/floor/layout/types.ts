// Coordinates are integer centimetres. Furniture is positioned by its centre.
export type XY = { x: number, y: number }
export type Wall = { a: XY, b: XY }
// Exterior edges come first, then partitions. Offset is measured from the start of the edge.
export type Door = { edge: number, offset: number, width: number, flip: boolean }
export type Placement = XY & {
  pointId: string
  width: number
  height: number
  round: boolean
}
export type Landmark = XY & {
  kind: 'beach' | 'water' | 'pool' | 'terrace' | 'street' | 'garden'
  width: number
  height: number
}
export type Level = {
  id: string
  spaceId: string
  name: string
  outline: XY[]
  walls: Wall[]
  doors: Door[]
  items: Placement[]
  landmarks?: Landmark[]
}
export type Space = {
  id: string
  name: string
  kind: 'restaurant' | 'lodging' | 'bar' | 'terrace' | 'events' | 'other'
}
export type Plan = { spaces: Space[], levels: Level[] }
export type Snapshot = { revision: number, plan: Plan }

export type Selection =
  | { kind: 'item', id: string }
  | { kind: 'vertex' | 'wall' | 'door' | 'landmark', index: number }
export type Tool = 'select' | 'outline' | 'wall' | 'door' | 'landmark'
