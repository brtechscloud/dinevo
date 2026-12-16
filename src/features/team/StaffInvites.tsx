import { useEffect, useState } from 'react'
import { UserPlus } from 'lucide-react'
import type { WorkspaceProps } from '../../shared/workspace'
import type { StaffRole } from '../../shared/workspace'
import { roleLabels, staffRoles } from '../../shared/permissions'
import { activeInvites, createInvite, revokeInvite, type RoleTemplate, type StaffLinks } from './api'
import { Invite } from './Invite'
import { useAction } from './useAction'

const clock = new Intl.DateTimeFormat('ro-RO', { timeStyle: 'medium' })

export function StaffInvites({ slug, revision, refresh, board, roles }: Pick<WorkspaceProps, 'slug' | 'revision' | 'refresh' | 'board'> & { roles: RoleTemplate[] }) {
  const { busy, error, run } = useAction()
  const [list, setList] = useState<StaffLinks>()
  const [readError, setReadError] = useState('')
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState('')
  const [version, setVersion] = useState(0)
  const [role, setRole] = useState<StaffRole>('ospatar')
  const assignable = staffRoles.filter(key => {
    const template = roles.find(item => item.role === key)
    return template && (board.staff_role === 'owner' || (key !== 'administrator' && template.permissions.every(p => board.permissions.includes(p))))
  })

  useEffect(() => {
    const request = new AbortController()
    activeInvites(slug, request.signal).then(result => {
      if (request.signal.aborted) return
      setList(result)
      setReadError('')
    }).catch(() => {
      if (!request.signal.aborted) setReadError('Nu am putut citi invitațiile active.')
    })
    return () => request.abort()
  }, [slug, revision, version])

  useEffect(() => {
    if (!list?.links.length) return
    const next = Math.min(...list.links.map(link => Date.parse(link.expires)))
    const timer = window.setTimeout(() => {
      setList(previous => previous && {
        ...previous, links: previous.links.filter(link => Date.parse(link.expires) > next),
      })
    }, Math.max(0, next - Date.now()))
    return () => window.clearTimeout(timer)
  }, [list])

  function generate() {
    if (!list) return
    if (!assignable.includes(role)) return
    run(() => createInvite(slug, role), ({ code, ...link }) => {
      // Only a freshly issued token can be shared. Reloading retains revocation access.
      setCodes(previous => ({ ...previous, [link.id]: code }))
      setSelected(link.id)
      setList({ ...list, links: [link, ...list.links] })
      setVersion(value => value + 1)
      refresh()
    })
  }

  function revoke(id: string) {
    run(() => revokeInvite(slug, id), () => {
      setList(previous => previous && { ...previous, links: previous.links.filter(link => link.id !== id) })
      setVersion(value => value + 1)
      refresh()
    })
  }

  return <section className="dv-surface team-add">
    <div className="dv-tools">
      <div>
        <h2>Invită un coleg</h2>
        {list && <p>{list.name} · O singură utilizare · 15 minute</p>}
      </div>
      <label>Rol în locație
        <select value={role} onChange={event => setRole(event.target.value as StaffRole)}>
          {!assignable.includes(role) && <option value={role} disabled>{roleLabels[role]}</option>}
          {assignable.map(key => <option key={key} value={key}>{roleLabels[key]}</option>)}
        </select>
      </label>
      <button type="button" className="primary" disabled={!list || busy || !assignable.includes(role)} onClick={generate}>
        <UserPlus aria-hidden /> Creează invitație
      </button>
    </div>
    {readError && <p role="alert" className="error">{readError}{' '}
      <button type="button" className="text-button" onClick={() => setVersion(value => value + 1)}>Reîncarcă</button>
    </p>}
    {error && <p className="error" role="alert">{error}</p>}
    {list?.links.map(({ id, expires, staff_role }) => <div key={id} className="team-link">
      <div className="dv-tools">
        <strong>Invitație · {staff_role ? roleLabels[staff_role] : id.slice(0, 6)}</strong>
        <span>Expiră la {clock.format(new Date(expires))}</span>
        {codes[id] && selected !== id &&
          <button type="button" className="text-button" onClick={() => setSelected(id)}>Arată linkul</button>}
        {(board.staff_role === 'owner' || (!!staff_role && assignable.includes(staff_role))) &&
          <button type="button" className="text-button" disabled={busy} onClick={() => revoke(id)}
            aria-label={'Revocă invitația ' + id.slice(0, 6)}>Revocă</button>}
      </div>
      {codes[id] && selected === id && <Invite code={codes[id]} venue={list.name} />}
    </div>)}
  </section>
}
