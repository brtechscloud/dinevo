import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { MapPin, Plus, QrCode, Trash2, Users } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import { QRDialog } from '../qr/QRDialog'
import { addPoint, createInvite, removePoint, removeStaff } from './api'
import { Invite } from './Invite'
import { useAction } from './useAction'
import './team.css'

export { JoinTeam } from './JoinTeam'

type Point = { id: string, label: string }
type Panel = 'points' | 'staff'
type TeamProps = {
  slug: string
  points: Point[]
  staff: { id: string, name: string }[]
  refresh: () => void
}

function TeamDialog({ panel, close, slug, points, staff, refresh }: TeamProps & {
  panel: Panel, close: () => void
}) {
  const { busy, error, run, clear } = useAction()
  const [qr, setQr] = useState<Point>()
  const [removing, setRemoving] = useState<Point>()
  const [label, setLabel] = useState('')
  const [code, setCode] = useState('')
  const serving = panel === 'points'
  const rows = serving ? points : staff.map(({ id, name }) => ({ id, label: name }))

  // Only keep the plaintext invite in this dialog. Expiry is enforced by the RPC.
  useEffect(() => {
    if (!code) return
    const timer = window.setTimeout(() => setCode(''), 15 * 60_000)
    return () => window.clearTimeout(timer)
  }, [code])

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!label.trim()) return
    run(() => addPoint(slug, label.trim()), () => {
      setLabel('')
      refresh()
    })
  }

  function dismiss() {
    if (busy) return
    if (!removing) return close()
    clear()
    setRemoving(undefined)
  }

  if (qr) return <QRDialog name={qr.label} slug={slug} pointId={qr.id} close={() => setQr(undefined)} />

  if (removing) return <Dialog key="confirm" close={dismiss}>
    <h2 id="dialog-title">{serving ? 'Elimini punctul?' : 'Retragi accesul?'}</h2>
    <p>{serving
      ? 'Vei elimina „' + removing.label + '” din lista de puncte de servire.'
      : '„' + removing.label + '” va pierde accesul la acest local.'}</p>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="team-confirm">
      <button type="button" className="text-button" disabled={busy} onClick={dismiss}>Anulează</button>
      <button type="button" className="primary" disabled={busy} onClick={() => run(
        () => serving ? removePoint(removing.id) : removeStaff(removing.id),
        () => { setRemoving(undefined); refresh() },
      )}>{serving ? 'Elimină punctul' : 'Retrage accesul'}</button>
    </div>
  </Dialog>

  return <Dialog close={dismiss}>
    <h2 id="dialog-title">{serving ? 'Puncte de servire' : 'Echipă'}</h2>
    <fieldset className="team-fields" disabled={busy} aria-busy={busy}>
      {serving ? <form className="edit-form" onSubmit={add}>
        <label>Denumire
          <input required value={label} maxLength={60} placeholder="Masa 4, bar sau camera 12"
            onChange={event => { setLabel(event.target.value); clear() }} />
        </label>
        <button className="primary" type="submit" disabled={!label.trim()}><Plus/>Adaugă punct</button>
      </form> : <Invite key={code ? 'created' : 'new'} code={code} generate={() => run(() => createInvite(slug), setCode)} />}
      {error && <p className="error" role="alert">{error}</p>}
      {rows.length ? <ul>
        {rows.map(item => <li key={item.id}>
          <strong>{item.label}</strong>
          {serving && <IconButton label={'Cod QR pentru ' + item.label}
            onClick={() => { clear(); setQr(item) }}><QrCode/></IconButton>}
          <IconButton label={(serving ? 'Elimină ' : 'Retrage accesul pentru ') + item.label}
            onClick={() => { clear(); setRemoving(item) }}><Trash2/></IconButton>
        </li>)}
      </ul> : <p>{serving ? 'Nu ai adăugat puncte de servire.' : 'Niciun angajat în echipă.'}</p>}
    </fieldset>
  </Dialog>
}

export function TeamTools(props: TeamProps) {
  const [panel, setPanel] = useState<Panel>()
  return <>
    <button className="team-trigger" type="button" onClick={() => setPanel('points')}>
      <MapPin/>Puncte de servire
    </button>
    <button className="team-trigger" type="button" onClick={() => setPanel('staff')}>
      <Users/>Echipă
    </button>
    {panel && createPortal(<TeamDialog key={props.slug} {...props} panel={panel} close={() => setPanel(undefined)}/>, document.body)}
  </>
}
