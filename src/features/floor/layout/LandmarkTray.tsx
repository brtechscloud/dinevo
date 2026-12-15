import { LandmarkIcon } from './LandmarkShape'
import { landmarkKinds, landmarkLimit, landmarkNames } from './landmarks'
import type { Landmark, Level, Selection } from './types'

type Props = {
  level: Level
  selection?: Selection
  select: (part?: Selection) => void
  addLandmark: (kind: Landmark['kind']) => void
}

export function LandmarkTray({ level, selection, select, addLandmark }: Props) {
  const marks = level.landmarks ?? []
  const full = marks.length >= landmarkLimit
  return <section className="landmark-tray" aria-label="Adaugă repere">
    <div>
      {landmarkKinds.map(kind => <button key={kind} type="button" disabled={full}
        aria-label={'Adaugă ' + landmarkNames[kind].toLocaleLowerCase('ro')}
        draggable={!full} onDragStart={event => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData('application/x-dinevo-landmark', kind)
        }} onClick={() => addLandmark(kind)}>
        <svg className="landmark-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <LandmarkIcon kind={kind} />
        </svg>
        {landmarkNames[kind]}
      </button>)}
    </div>
    {full && <p role="status">Ai atins limita de {landmarkLimit} de repere pe nivel.</p>}
    {!!marks.length && <select aria-label="Repere pe nivel"
      value={selection?.kind === 'landmark' ? selection.index : ''}
      onChange={event => select(event.target.value ? { kind: 'landmark', index: Number(event.target.value) } : undefined)}>
      <option value="">Alege un reper din plan</option>
      {marks.map((mark, index) => <option value={index} key={index}>{index + 1} · {landmarkNames[mark.kind]}</option>)}
    </select>}
  </section>
}
