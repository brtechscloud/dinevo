import { DoorOpen, GripVertical, MapPinned, MousePointer2, Plus, Redo2, Spline, SquareDashed, Undo2 } from 'lucide-react'
import type { Point } from '../../../shared/workspace'
import { IconButton } from '../../../shared/ui/IconButton'
import { kinds } from '../model'
import type { Level, Tool } from './types'
import type { PlanState } from './usePlan'

const modes = [
  { id: 'select', label: 'Mută', icon: MousePointer2 },
  { id: 'outline', label: 'Contur', icon: SquareDashed },
  { id: 'wall', label: 'Perete', icon: Spline },
  { id: 'door', label: 'Ușă', icon: DoorOpen },
  { id: 'landmark', label: 'Repere', icon: MapPinned },
] as const

export function PlanTools({ state, level, tool, choose }: {
  state: PlanState, level: Level, tool: Tool, choose: (tool: Tool) => void
}) {
  return <div className="map-tools">
    {modes.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={tool === id}
      disabled={(id === 'wall' && level.walls.length >= 64) || (id === 'door' && level.doors.length >= 128)}
      onClick={() => choose(id)}><Icon aria-hidden />{label}</button>)}
    <div>
      <IconButton label="Anulează ultima modificare" disabled={!state.canUndo}
        onClick={() => { state.travel(true); choose('select') }}><Undo2 /></IconButton>
      <IconButton label="Refă modificarea" disabled={!state.canRedo}
        onClick={() => { state.travel(false); choose('select') }}><Redo2 /></IconButton>
    </div>
  </div>
}

export function PointTray({ points, place, add }: {
  points: Point[], place: (point: Point) => void, add: () => void
}) {
  return <section className="map-tray">
    <div className="map-tray-title">
      <h2>De așezat · {points.length}</h2>
      <button type="button" className="back" onClick={add}><Plus />Adaugă punct</button>
    </div>
    {points.length > 0 && <div className="map-palette">
      {points.map(point => <button draggable key={point.id}
        title={kinds[point.kind] + ' · ' + point.zone + ' · ' + point.seats + ' locuri'}
        onDragStart={e => {
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('application/x-dinevo-point', point.id)
        }} onClick={() => place(point)}>
        <GripVertical aria-hidden />{point.label}
      </button>)}
    </div>}
  </section>
}
