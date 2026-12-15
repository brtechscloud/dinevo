import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import type { Point, Staff, Visit } from '../../shared/workspace'
import { ActionDialog, type DialogProps } from './ActionDialog'
import { assignVisit, closeVisit, openVisit } from './api'
import { people, since, staffName } from './model'

type StartProps = DialogProps & { point: Point, opened: (id: string) => void }

export function StartVisit({ point, opened, ...dialog }: StartProps) {
  const [count, setCount] = useState(String(Math.min(point.seats, 2)))
  return <ActionDialog {...dialog} title={point.label} action="Deschide vizita"
    submit={async () => opened(await openVisit(point.id, Number(count)))}>
    <div>
      <label htmlFor="floor-guest-count">Număr de oaspeți</label>
      <div className="floor-counter">
        <IconButton label="Scade numărul de oaspeți" disabled={Number(count) <= 1}
          onClick={() => setCount(String(Number(count) - 1))}><Minus /></IconButton>
        <input id="floor-guest-count" type="number" min={1} max={point.seats} required inputMode="numeric" value={count}
          onChange={e => setCount(e.target.value)} />
        <IconButton label="Crește numărul de oaspeți" disabled={Number(count) >= point.seats}
          onClick={() => setCount(String(Number(count) + 1))}><Plus /></IconButton>
      </div>
    </div>
    <p className="floor-caption">După deschidere vei vedea PIN-ul pentru comenzile prin QR.</p>
  </ActionDialog>
}

type Props = DialogProps & {
  label: string
  visit: Visit
  staff: Staff[]
  requested: boolean
  working: boolean
}

export function VisitDialog({ label, visit, staff, requested, working, ...dialog }: Props) {
  const [ending, setEnding] = useState(false)
  const [member, setMember] = useState(visit.assignee ?? '')
  const active = staff.filter(person => person.shift_since)
  const owner = staff.find(person => person.id === visit.assignee)

  if (ending && working) return <ActionDialog {...dialog} key="close" title="Închei vizita?"
    action="Încheie vizita" disabled={requested} submit={async () => { await closeVisit(visit.id); dialog.close() }}>
    <p>Eliberezi „{label}”. PIN-ul expiră și oaspeții pierd accesul la comenzile vizitei.</p>
    {requested && <p role="alert">Încheie mai întâi cererea de servire.</p>}
  </ActionDialog>

  const details = <p>{people(visit.party_size)} · De la <time dateTime={visit.opened_at}>{since(visit.opened_at)}</time></p>
  if (!working) return <Dialog close={dialog.close}>
    <h2 id="dialog-title">{label}</h2>
    {details}
    <p>{owner ? staffName(owner) : 'Fără ospătar'}</p>
    <p>Începe tura din Echipă ca să gestionezi vizita.</p>
  </Dialog>

  return <ActionDialog {...dialog} title={label} action="Salvează"
    disabled={(visit.assignee ?? '') === member || (!!member && !active.some(person => person.id === member))}
    submit={async () => { await assignVisit(visit.id, member); dialog.close() }}
    secondary={<button type="button" className="dv-secondary" onClick={() => setEnding(true)}>Încheie vizita</button>}>
    {details}
    <div className="floor-pin">PIN pentru oaspeți<strong>{visit.pin}</strong></div>
    <label>Ospătar
      <select value={member} onChange={event => setMember(event.target.value)}>
        <option value="">Fără ospătar</option>
        {owner && !owner.shift_since && <option disabled value={owner.id}>{owner.name} · Tură încheiată</option>}
        {active.map(person => <option key={person.id} value={person.id}>{staffName(person)}</option>)}
      </select>
    </label>
    {!active.length && <p className="floor-caption">Niciun ospătar în tură.</p>}
  </ActionDialog>
}
