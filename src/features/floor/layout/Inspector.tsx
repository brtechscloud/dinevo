import { useState } from 'react'
import { ArrowLeft, ChevronDown, FlipVertical2, Pencil, RotateCw, Trash2 } from 'lucide-react'
import type { Point } from '../../../shared/workspace'
import { bounds, edges, length } from './geometry'
import { alignLandmark, landmarkNames, landmarkSize, sides, type Side } from './landmarks'
import { applyShape, removeSelected, resizeLevel, spaceKinds } from './model'
import type { Landmark, Level, Placement, Selection, Space, XY } from './types'
import './inspector.css'

type Props = {
  level: Level
  space: Space
  points: Point[]
  selection?: Selection
  select: (value?: Selection) => void
  update: (next: Level) => void
  updateSpace: (next: Space) => void
  editPoint: (id: string) => void
}

const metres = (cm: number) => (cm / 100).toLocaleString('ro-RO', { maximumFractionDigits: 2, useGrouping: false })

type FieldProps = { label: string, value: string, numeric?: boolean, commit: (text: string) => string | void }

// Keep partial input out of plan history. Each completed edit is one undo step.
function Field({ label, value, numeric, commit }: FieldProps) {
  const [draft, setDraft] = useState<string>()
  const [error, setError] = useState('')
  return <label>
    {label}
    <span className="plan-field">
      <input value={draft ?? value} inputMode={numeric ? 'decimal' : 'text'} maxLength={numeric ? 10 : 48}
        aria-invalid={!!error} onChange={event => { setError(''); setDraft(event.target.value) }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || !['Enter', 'Escape'].includes(event.key)) return
          event.preventDefault()
          event.stopPropagation()
          if (event.key === 'Escape') event.currentTarget.value = value
          event.currentTarget.blur()
        }}
        onBlur={event => {
          const text = event.target.value.trim()
          setDraft(undefined)
          setError(text === value ? '' : !text ? 'Completează câmpul.' : commit(text) || '')
        }} />
      {numeric && <span aria-hidden="true">m</span>}
    </span>
    {error && <span className="error" role="alert">{error}</span>}
  </label>
}

type MeasureProps = { label: string, value: number, min: number, max: number, change: (cm: number) => void }

function Measure({ label, value, min, max, change }: MeasureProps) {
  return <Field label={label} numeric value={metres(value)} commit={text => {
    if (!/^-?(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})$/.test(text)) return 'Folosește cel mult două zecimale.'
    const cm = Math.round(Number(text.replace(',', '.')) * 100)
    if (cm < min || cm > max) return 'Între ' + metres(min) + ' și ' + metres(max) + ' m.'
    if (cm !== value) change(cm)
  }} />
}

function Position({ name, point, origin, change }: {
  name: string, point: XY, origin: XY, change: (next: XY) => void
}) {
  return <fieldset className="plan-pair">
    <legend>{name}</legend>
    {(['x', 'y'] as const).map(axis => <Measure key={axis} label={axis.toUpperCase()}
      value={point[axis] - origin[axis]} min={-100000 - origin[axis]} max={100000 - origin[axis]}
      change={cm => change({ ...point, [axis]: cm + origin[axis] })} />)}
  </fieldset>
}

function Dimensions({ size, change, limits = { min: 40, max: 5000 } }: {
  size: Pick<Placement, 'width' | 'height'>, change: (width: number, height: number) => void,
  limits?: { min: number, max: number }
}) {
  return <div className="plan-pair">
    <Measure label="Lățime" value={size.width} {...limits} change={width => change(width, size.height)} />
    <Measure label="Lungime" value={size.height} {...limits} change={height => change(size.width, height)} />
  </div>
}

const shapes = [
  { id: 'rect', label: 'Dreptunghi', path: 'M2 4H26V20H2Z' },
  { id: 'L', label: 'L', path: 'M2 2H16V11H26V22H2Z' },
  { id: 'U', label: 'U', path: 'M2 2H9V13H19V2H26V22H2Z' },
  { id: 'T', label: 'T', path: 'M2 2H26V10H19V22H9V10H2Z' },
] as const

function ShapeOptions({ level, update }: Pick<Props, 'level' | 'update'>) {
  const [pending, setPending] = useState<typeof shapes[number]>()
  const exterior = level.doors.some(door => door.edge < level.outline.length)
  return <fieldset className="plan-presets">
    <legend>Înlocuiește conturul</legend>
    <div>{shapes.map(shape => <button key={shape.id} type="button" className="dv-secondary"
      title={shape.label} aria-label={'Contur ' + shape.label} aria-pressed={pending?.id === shape.id}
      onClick={() => exterior ? setPending(shape) : update(applyShape(level, shape.id))}>
      <svg viewBox="0 0 28 24" width="28" height="24" aria-hidden="true"><path d={shape.path} /></svg>
    </button>)}</div>
    {pending && <div className="plan-warning">
      <p role="alert">Conturul „{pending.label}” va elimina ușile exterioare.</p>
      <button type="button" className="primary" onClick={() => {
        update(applyShape(level, pending.id))
        setPending(undefined)
      }}>Aplică forma</button>
      <button type="button" className="back" onClick={() => setPending(undefined)}>Anulează</button>
    </div>}
  </fieldset>
}

function LevelFields({ level, space, update, updateSpace }: Props) {
  return <>
    <div className="plan-fields">
      <Field label="Numele spațiului" value={space.name} commit={name => updateSpace({ ...space, name })} />
      <label>Tipul spațiului
        <span className="select-field">
          <select value={space.kind} onChange={event => updateSpace({ ...space, kind: event.target.value as Space['kind'] })}>
            {Object.entries(spaceKinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
          </select>
          <ChevronDown aria-hidden="true" />
        </span>
      </label>
    </div>
    <div className="plan-fields">
      <Field label="Numele nivelului" value={level.name} commit={name => update({ ...level, name })} />
      <Dimensions limits={{ min: 200, max: 100000 }} size={bounds(level.outline)} change={(w, h) => update(resizeLevel(level, w, h))} />
      <ShapeOptions level={level} update={update} />
    </div>
  </>
}

function ItemFields({ level, points, update, editPoint, item }: Props & { item: Placement }) {
  const point = points.find(p => p.id === item.pointId)
  const patch = (change: Partial<Placement>) => update({
    ...level, items: level.items.map(row => row === item ? { ...row, ...change } : row),
  })
  return <>
    <h3>{point?.label ?? 'Punct de servire'}</h3>
    {point && <p>{point.zone} · {point.seats === 1 ? '1 loc' : point.seats + ' locuri'}</p>}
    <div className="plan-fields">
      <Dimensions size={item} change={(width, height) => patch({ width, height })} />
      <Position name="Centrul pe plan" point={item} origin={bounds(level.outline)} change={patch} />
      {point?.kind === 'table' && <label className="plan-round">
        <input type="checkbox" checked={item.round} onChange={event => patch({ round: event.target.checked })} />
        Masă rotundă
      </label>}
      <button className="dv-secondary" type="button" disabled={item.width === item.height}
        onClick={() => patch({ width: item.height, height: item.width })}><RotateCw/>Rotește 90°</button>
      {point && <button className="dv-secondary" type="button" onClick={() => editPoint(point.id)}>
        <Pencil/>Editează punctul
      </button>}
    </div>
  </>
}

function GeometryFields({ level, update, selection }: Pick<Props, 'level' | 'update'> & {
  selection: Exclude<Selection, { kind: 'item' }>
}) {
  const { kind, index } = selection
  const origin = bounds(level.outline)
  if (kind === 'landmark') {
    const mark = level.landmarks?.[index]
    if (!mark) return null
    const patch = (change: Partial<Landmark>) => update({
      ...level, landmarks: level.landmarks?.map((row, i) => i === index ? { ...row, ...change } : row),
    })
    return <>
      <h3>{landmarkNames[mark.kind]} · {index + 1}</h3>
      <div className="plan-fields">
        <label>Tip de reper
          <select value={mark.kind} onChange={event => patch({ kind: event.target.value as Landmark['kind'] })}>
            {Object.entries(landmarkNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <Dimensions size={mark} limits={landmarkSize} change={(width, height) => patch({ width, height })} />
        <fieldset>
          <legend>Așezare față de clădire</legend>
          <div className="landmark-align">
            {Object.entries(sides).map(([side, label]) => <button key={side} type="button" className="dv-secondary"
              data-side={side} onClick={() => patch(alignLandmark(mark, origin, side as Side))}>{label}</button>)}
          </div>
        </fieldset>
        <Position name="Centrul reperului" point={mark} origin={origin} change={patch} />
        <button type="button" className="dv-secondary" disabled={mark.width === mark.height}
          onClick={() => patch({ width: mark.height, height: mark.width })}><RotateCw />Rotește 90°</button>
      </div>
    </>
  }
  if (kind === 'door') {
    const door = level.doors[index]
    if (!door) return null
    const segment = edges(level)[door.edge]
    const size = segment ? Math.floor(length(segment)) : 0
    const patch = (next: typeof door) => update({
      ...level, doors: level.doors.map((row, i) => i === index ? next : row),
    })
    return <>
      <h3>Ușa {index + 1}</h3>
      <p>Distanța se măsoară de la începutul peretelui până la marginea ușii.</p>
      <div className="plan-pair">
        <Measure label="Lățime" value={door.width} min={50} max={Math.max(50, Math.min(800, size))}
          change={width => patch({ ...door, width, offset: Math.max(0, Math.min(door.offset, size - width)) })} />
        <Measure label="Distanță" value={door.offset} min={0} max={Math.max(0, size - door.width)}
          change={offset => patch({ ...door, offset })} />
      </div>
      <button type="button" className="dv-secondary" onClick={() => patch({ ...door, flip: !door.flip })}>
        <FlipVertical2/>Inversează deschiderea
      </button>
    </>
  }
  if (kind === 'wall') {
    const wall = level.walls[index]
    if (!wall) return null
    return <>
      <h3>Peretele {index + 1} · {metres(length(wall))} m</h3>
      <div className="plan-fields">
        {(['a', 'b'] as const).map(end => <Position key={end} name={end === 'a' ? 'Capăt A' : 'Capăt B'}
          point={wall[end]} origin={origin} change={point => update({ ...level,
            walls: level.walls.map((row, i) => i === index ? { ...row, [end]: point } : row),
          })} />)}
      </div>
    </>
  }
  const vertex = level.outline[index]
  return vertex && <Position name={'Colțul ' + (index + 1)} point={vertex} origin={origin}
    change={point => update({ ...level, outline: level.outline.map((row, i) => i === index ? point : row) })} />
}

const removal = {
  item: 'Scoate din plan', vertex: 'Elimină colțul', wall: 'Elimină peretele', door: 'Elimină ușa',
  landmark: 'Elimină reperul',
}

export function Inspector(props: Props) {
  const { level, selection, select, update } = props
  const id = selection?.kind === 'item' ? selection.id : selection?.index
  const item = level.items.find(row => row.pointId === id)
  const canRemove = selection && (selection.kind !== 'vertex' || level.outline.length > 3)
  const removesDoors = canRemove && (selection.kind === 'wall' || selection.kind === 'vertex')
    && removeSelected(level, selection).doors.length < level.doors.length
  return <section className="plan-inspector" aria-label="Proprietăți"
    key={level.id + ':' + selection?.kind + ':' + id}>
    {!selection ? <LevelFields {...props} /> : <>
      <button type="button" className="back" onClick={() => select()}><ArrowLeft/>Înapoi la nivel</button>
      {selection.kind === 'item' ? item && <ItemFields {...props} item={item} />
        : <GeometryFields level={level} update={update} selection={selection} />}
      {selection.kind !== 'door' && <p>Coordonatele pornesc din stânga sus. X crește spre dreapta, Y în jos.</p>}
      {removesDoors && <p>Vei elimina și ușile de pe latura afectată.</p>}
      {canRemove && <button type="button" className="plan-remove" onClick={() => {
        update(removeSelected(level, selection))
        select()
      }}><Trash2/>{removal[selection.kind]}</button>}
    </>}
  </section>
}
