import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import type { Point, Staff, Visit } from '../../shared/workspace'
import { ActionDialog, type DialogProps } from './ActionDialog'
import { assignVisit, closeVisit, openVisit, setVisitSize } from './api'
import { capacity, people, since, staffName } from './model'

type CounterProps = { seats: number, count: string, setCount: (value: string) => void }

function GuestCounter({ seats, count, setCount }: CounterProps) {
  const guests = Number(count)
  function step(delta: number) {
    setCount(String(Math.min(seats, Math.max(1, Math.trunc(guests) + delta))))
  }
  return <div>
    <label htmlFor="floor-guest-count">Număr de oaspeți · {capacity(seats)}</label>
    <div className="floor-counter">
      <IconButton label="Scade numărul de oaspeți" disabled={guests <= 1} onClick={() => step(-1)}>
        <Minus />
      </IconButton>
      <input id="floor-guest-count" type="number" min={1} max={seats} required inputMode="numeric"
        value={count} onChange={event => setCount(event.target.value)} />
      <IconButton label="Crește numărul de oaspeți" disabled={guests >= seats} onClick={() => step(1)}>
        <Plus />
      </IconButton>
    </div>
  </div>
}

type StartProps = DialogProps & { point: Point, opened: (id: string) => void }

export function StartVisit({ point, opened, ...dialog }: StartProps) {
  const [count, setCount] = useState(String(Math.min(point.seats, 2)))
  return <ActionDialog {...dialog} title={point.label} action="Deschide vizita"
    submit={async () => opened(await openVisit(point.id, Number(count)))}>
    <GuestCounter seats={point.seats} count={count} setCount={setCount} />
    <p className="floor-caption">După deschidere vei vedea PIN-ul pentru comenzile prin QR.</p>
  </ActionDialog>
}

type SizeProps = DialogProps & { label: string, visit: Visit, seats: number }

function ChangeSize({ label, visit, seats, ...dialog }: SizeProps) {
  const [expected] = useState(visit.party_size)
  const [count, setCount] = useState(String(expected))
  const changed = visit.party_size !== expected
  const guests = Number(count)
  return <ActionDialog {...dialog} title={label} action="Salvează numărul"
    disabled={changed || guests === expected || !Number.isInteger(guests) || guests < 1 || guests > seats}
    submit={async () => { await setVisitSize(visit.id, guests, expected); dialog.close() }}>
    <GuestCounter seats={seats} count={count} setCount={setCount} />
    {changed && <p className="error" role="alert">
      Numărul s-a schimbat între timp. Redeschide formularul pentru a modifica valoarea actuală ({people(visit.party_size)}).
    </p>}
  </ActionDialog>
}

type Props = SizeProps & {
  staff: Staff[]
  requested: boolean
  working: boolean
}

export function VisitDialog({ label, visit, seats, staff, requested, working, ...dialog }: Props) {
  const [view, setView] = useState<'details' | 'size' | 'close'>('details')
  const [member, setMember] = useState(visit.assignee ?? '')
  const active = staff.filter(person => person.shift_since)
  const owner = staff.find(person => person.id === visit.assignee)

  if (view === 'size' && working) return <ChangeSize label={label} visit={visit} seats={seats}
    refresh={dialog.refresh} close={() => setView('details')} />

  if (view === 'close' && working) return <ActionDialog {...dialog} key="close" title="Închei vizita?"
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
    secondary={<button type="button" className="dv-secondary" onClick={() => setView('close')}>Încheie vizita</button>}>
    <div className="dv-tools">
      {details}
      {seats > 1 && <button type="button" className="text-button" onClick={() => setView('size')}>
        Schimbă numărul de oaspeți
      </button>}
    </div>
    {visit.pin && <div className="floor-pin">PIN pentru oaspeți<strong>{visit.pin}</strong></div>}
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
