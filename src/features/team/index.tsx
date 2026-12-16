import { useEffect, useState } from 'react'
import { Clock3, Pencil, Trash2 } from 'lucide-react'
import type { WorkspaceProps } from '../../shared/workspace'
import { can, roleLabels } from '../../shared/permissions'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import { removeStaff, setShift, teamAccess, type RoleTemplate, type TeamAccess, type TeamMember } from './api'
import { MemberAccess, TemplateAccess } from './AccessEditor'
import { StaffInvites } from './StaffInvites'
import { useAction } from './useAction'
import './team.css'

export { JoinTeam } from './JoinTeam'
export { InvitePage, pendingInvite } from './InvitePage'

const clock = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' })

export function Team({ slug, board, refresh, revision }: WorkspaceProps) {
  const { busy, error, run, clear } = useAction()
  const manage = can(board, 'team')
  const owner = board.staff_role === 'owner'
  const [access, setAccess] = useState<TeamAccess>()
  const [readError, setReadError] = useState('')
  const [version, setVersion] = useState(0)
  const [removing, setRemoving] = useState<TeamMember>()
  const [editing, setEditing] = useState<TeamMember>()
  const [template, setTemplate] = useState<RoleTemplate>()

  useEffect(() => {
    if (!manage) return
    const request = new AbortController()
    teamAccess(slug, request.signal).then(result => {
      if (!request.signal.aborted) { setAccess(result); setReadError('') }
    }).catch(() => {
      if (!request.signal.aborted) { setAccess(undefined); setReadError('Nu am putut citi accesul echipei.') }
    })
    return () => request.abort()
  }, [slug, manage, revision, version])

  function updated() {
    setEditing(undefined)
    setTemplate(undefined)
    setRemoving(undefined)
    setVersion(value => value + 1)
    refresh()
  }

  function editable(member: TeamMember) {
    return owner || (member.role !== 'administrator' && member.role !== 'owner'
      && member.permissions.every(key => board.permissions.includes(key))
      && !board.staff.some(person => person.id === member.id && person.mine))
  }

  const members = manage ? access?.members ?? [] : board.staff.filter(person => person.mine)
  const active = members.filter(member => member.shift_since).length
  const isMine = (id: string) => board.staff.some(person => person.id === id && person.mine)

  return <div className="dv-section">
    {manage && access && <StaffInvites key={slug} slug={slug} board={board} roles={access.roles}
      refresh={refresh} revision={revision} />}
    {manage && readError && <p className="error" role="alert">{readError}{' '}
      <button className="text-button" onClick={() => setVersion(value => value + 1)}>Reîncearcă</button>
    </p>}
    <section className="dv-surface team-roster">
      <h2>{manage ? 'În tură · ' + active + ' din ' + members.length : 'Tura mea'}</h2>
      {error && !removing && <p className="error" role="alert">{error}</p>}
      <ul>
        {members.map(member => {
          const mine = isMine(member.id)
          const points = board.points.filter(p => p.visit?.assignee === member.id).map(p => p.label)
          const canEdit = manage && 'permissions' in member && editable(member)
          return <li key={member.id}>
            <div className="member-info">
              <strong>{member.name}{mine && ' · tu'}</strong>
              <p>{roleLabels[member.role]} · {member.shift_since
                ? 'În tură de la ' + clock.format(new Date(member.shift_since)) : 'În afara turei'}</p>
              {points.length > 0 && <p>{points.join(' · ')}</p>}
            </div>
            {mine && <button className={member.shift_since ? 'dv-secondary' : 'primary'} disabled={busy}
              onClick={() => run(() => setShift(member.id, !member.shift_since), refresh)}>
              <Clock3 />{member.shift_since ? 'Încheie tura' : 'Începe tura'}
            </button>}
            {canEdit && 'permissions' in member && <>
              <IconButton label={'Editează accesul pentru ' + member.name} disabled={busy}
                onClick={() => setEditing(member)}><Pencil /></IconButton>
              <IconButton label={'Retrage accesul pentru ' + member.name} disabled={busy}
                onClick={() => { clear(); setRemoving(member) }}><Trash2 /></IconButton>
            </>}
          </li>
        })}
      </ul>
      {manage && access && !members.length && <p>Nu ai încă angajați în echipă.</p>}
      {!manage && !members.length && <p>Nu există o tură personală pentru acest cont.</p>}
    </section>
    {owner && manage && access && <section className="dv-surface team-roster">
      <h2>Roluri și permisiuni</h2>
      <p>Configurează permisiunile implicite pentru fiecare rol în această locație.</p>
      <ul>{access.roles.filter(item => item.role !== 'owner').map(item => <li key={item.role}>
        <div className="member-info"><strong>{roleLabels[item.role]}</strong>
          <p>{item.permissions.length} permisiuni</p></div>
        <IconButton label={'Editează rolul ' + roleLabels[item.role]} onClick={() => setTemplate(item)}><Pencil /></IconButton>
      </li>)}</ul>
    </section>}
    {editing && access && <MemberAccess member={editing} roles={access.roles} permissions={access.permissions}
      board={board} slug={slug} close={() => setEditing(undefined)} saved={updated} />}
    {template && access && <TemplateAccess template={template} permissions={access.permissions} slug={slug}
      close={() => setTemplate(undefined)} saved={updated} />}
    {removing && <Dialog close={() => { if (!busy) { clear(); setRemoving(undefined) } }}>
      <h2 id="dialog-title">Retragi accesul?</h2>
      <p>{removing.name} va pierde accesul la acest local. Cererile active vor reveni în coadă.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="team-confirm">
        <button className="text-button" disabled={busy} onClick={() => { clear(); setRemoving(undefined) }}>Anulează</button>
        <button className="primary" disabled={busy} onClick={() => run(
          () => removeStaff(removing.id), updated,
        )}>Retrage accesul</button>
      </div>
    </Dialog>}
  </div>
}
