import { useEffect, useState } from 'react'
import { Clock3, Trash2 } from 'lucide-react'
import type { Staff, WorkspaceProps } from '../../shared/workspace'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import { createInvite, removeStaff, setShift } from './api'
import { Invite } from './Invite'
import { useAction } from './useAction'
import './team.css'

export { JoinTeam } from './JoinTeam'

function InviteTool({ slug }: { slug: string }) {
  const { busy, error, run } = useAction()
  const [code, setCode] = useState('')
  useEffect(() => {
    if (!code) return
    const timer = window.setTimeout(() => setCode(''), 15 * 60_000)
    return () => window.clearTimeout(timer)
  }, [code])

  return <section className="dv-surface dv-tools team-add">
    <div><h2>Invită un ospătar</h2><p>Trimite-i codul pentru a intra în echipa localului.</p></div>
    <fieldset className="team-fields" disabled={busy}>
      <Invite key={code} code={code} generate={() => run(() => createInvite(slug), setCode)} />
      {error && <p className="error" role="alert">{error}</p>}
    </fieldset>
  </section>
}

const clock = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' })

export function Team({ slug, board, refresh }: WorkspaceProps) {
  const { busy, error, run, clear } = useAction()
  const [removing, setRemoving] = useState<Staff>()
  const admin = board.role === 'admin'
  const active = board.staff.filter(member => member.shift_since).length
  function close() {
    if (busy) return
    clear()
    setRemoving(undefined)
  }

  return <div className="dv-section">
    {admin && <InviteTool slug={slug} />}
    <section className="dv-surface team-roster">
      <h2>În tură · {active} din {board.staff.length}</h2>
      {error && !removing && <p className="error" role="alert">{error}</p>}
      <ul>
        {board.staff.map(member => {
          const points = board.points.filter(p => p.visit?.assignee === member.id).map(p => p.label)
          return <li key={member.id}>
            <div className="member-info">
              <strong>{member.name}{member.mine && ' · tu'}</strong>
              <p>{member.shift_since ? 'În tură de la ' + clock.format(new Date(member.shift_since)) : 'În afara turei'}</p>
              {points.length > 0 && <p>{points.join(' · ')}</p>}
            </div>
            {(admin || member.mine) && <button className={member.shift_since ? 'dv-secondary' : 'primary'}
              disabled={busy} onClick={() => run(() => setShift(member.id, !member.shift_since), refresh)}>
              <Clock3 />{member.shift_since ? 'Încheie tura' : 'Începe tura'}
            </button>}
            {admin && <IconButton label={'Retrage accesul pentru ' + member.name} disabled={busy}
              onClick={() => { clear(); setRemoving(member) }}><Trash2 /></IconButton>}
          </li>
        })}
      </ul>
      {!board.staff.length && <p>Nu ai încă angajați în echipă.</p>}
    </section>
    {removing && <Dialog close={close}>
      <h2 id="dialog-title">Retragi accesul?</h2>
      <p>{removing.name} va pierde accesul la acest local. Cererile active vor reveni în coadă.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="team-confirm">
        <button className="text-button" disabled={busy} onClick={close}>Anulează</button>
        <button className="primary" disabled={busy} onClick={() => run(
          () => removeStaff(removing.id), () => { setRemoving(undefined); refresh() },
        )}>Retrage accesul</button>
      </div>
    </Dialog>}
  </div>
}
