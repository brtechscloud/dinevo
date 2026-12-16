import { useState } from 'react'
import { Dialog } from '../../shared/ui/Dialog'
import { permissionLabels, roleLabels, staffRoles, type Permission } from '../../shared/permissions'
import type { Board, StaffRole } from '../../shared/workspace'
import { setRolePermissions, setStaffAccess, type RoleTemplate, type TeamMember } from './api'
import { useAction } from './useAction'

function PermissionFields({ selected, available, change }: {
  selected: Permission[], available: Permission[], change: (value: Permission[]) => void
}) {
  return <fieldset className="team-permissions">
    <legend>Permisiuni în această locație</legend>
    {available.map(key => <label key={key}>
      <input type="checkbox" checked={selected.includes(key)}
        onChange={event => change(event.target.checked ? [...selected, key] : selected.filter(item => item !== key))} />
      {permissionLabels[key]}
    </label>)}
  </fieldset>
}

export function MemberAccess({ member, roles, permissions, board, slug, close, saved }: {
  member: TeamMember, roles: RoleTemplate[], permissions: Permission[], board: Board, slug: string, close: () => void, saved: () => void
}) {
  const { busy, error, run } = useAction()
  const [role, setRole] = useState(member.role)
  const [custom, setCustom] = useState(member.custom_permissions !== null)
  const [selected, setSelected] = useState<Permission[]>(member.custom_permissions ?? member.permissions)
  const available = permissions.filter(key => board.permissions.includes(key))
  const templates = roles.filter(item => staffRoles.includes(item.role)
    && (board.staff_role === 'owner' || (item.role !== 'administrator' && item.permissions.every(p => available.includes(p)))))

  function chooseRole(value: StaffRole) {
    setRole(value)
    setSelected(roles.find(item => item.role === value)?.permissions ?? [])
  }

  return <Dialog close={() => !busy && close()}>
    <h2 id="dialog-title">Acces · {member.name}</h2>
    <form className="edit-form" onSubmit={event => {
      event.preventDefault()
      void run(() => setStaffAccess(slug, member.id, role, custom ? selected : null), saved)
    }}>
      <label>Rol în locație
        <select value={role} onChange={event => chooseRole(event.target.value as StaffRole)} disabled={busy}>
          {templates.map(item => <option key={item.role} value={item.role}>{roleLabels[item.role]}</option>)}
        </select>
      </label>
      <label className="team-check">
        <input type="checkbox" checked={custom} disabled={busy} onChange={event => {
          setCustom(event.target.checked)
          if (event.target.checked) setSelected(roles.find(item => item.role === role)?.permissions ?? [])
        }} />
        Personalizează permisiunile
      </label>
      {custom ? <PermissionFields selected={selected} available={available} change={setSelected} />
        : <p>Permisiunile sunt preluate din rolul ales.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="team-confirm">
        <button type="button" className="text-button" disabled={busy} onClick={close}>Anulează</button>
        <button className="primary" disabled={busy || !templates.some(item => item.role === role)}>Salvează accesul</button>
      </div>
    </form>
  </Dialog>

}

export function TemplateAccess({ template, permissions, slug, close, saved }: {
  template: RoleTemplate, permissions: Permission[], slug: string, close: () => void, saved: () => void
}) {
  const { busy, error, run } = useAction()
  const [selected, setSelected] = useState(template.permissions)
  return <Dialog close={() => !busy && close()}>
    <h2 id="dialog-title">Rol · {roleLabels[template.role]}</h2>
    <form className="edit-form" onSubmit={event => {
      event.preventDefault()
      void run(() => setRolePermissions(slug, template.role, selected), saved)
    }}>
      <p>Schimbarea se aplică membrilor care moștenesc permisiunile acestui rol.</p>
      <PermissionFields selected={selected} available={permissions} change={setSelected} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="team-confirm">
        <button type="button" className="text-button" disabled={busy} onClick={close}>Anulează</button>
        <button className="primary" disabled={busy}>Salvează rolul</button>
      </div>
    </form>
  </Dialog>
}
