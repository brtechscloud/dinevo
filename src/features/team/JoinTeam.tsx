import { useState, type FormEvent } from 'react'
import { UserPlus } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { roleLabels } from '../../shared/permissions'
import { joinStaff, previewInvite, type InviteInfo } from './api'
import { useAction } from './useAction'

type Props = { joined: (slug: string) => void }

type Acceptance = Props & { code: string, info: InviteInfo, action: ReturnType<typeof useAction> }

export function AcceptInvite({ joined, code, info, action }: Acceptance) {
  const { busy, error, run, clear } = action
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    run(() => joinStaff(code, name), joined)
  }

  return <form className="edit-form" onSubmit={submit} autoComplete="off" onChange={clear}>
    <p>Vei lucra ca {roleLabels[info.staff_role].toLocaleLowerCase('ro-RO')} la <strong>{info.name}</strong>.</p>
    <label>Nume afișat
      <input required name="name" pattern=".*\S.*" maxLength={60} disabled={busy} />
    </label>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy} type="submit">
      {busy ? 'Se verifică…' : 'Acceptă invitația'}
    </button>
  </form>
}

function JoinDialog({ joined, close }: Props & { close: () => void }) {
  const [invite, setInvite] = useState<{ code: string, info: InviteInfo }>()
  const action = useAction()
  const { busy, error, run, clear } = action
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('invite')).trim()
    run(async () => {
      const info = await previewInvite(code)
      if (!info) throw new Error('Invitația este invalidă, expirată sau deja folosită.')
      return { code, info }
    }, setInvite)
  }

  return <Dialog close={() => !busy && close()}>
    <h2 id="dialog-title">Invitație în echipă</h2>
    {invite ? <AcceptInvite {...invite} joined={joined} action={action} /> :
      <form className="edit-form" onSubmit={submit} autoComplete="off" onChange={clear}>
        <label>Cod de invitație
          <input required name="invite" spellCheck={false} autoCapitalize="none" disabled={busy}
            pattern="\s*[A-Fa-f0-9]{32}\s*" title="Codul conține 32 de caractere." />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy} type="submit">
          {busy ? 'Se verifică…' : 'Verifică invitația'}
        </button>
      </form>}
  </Dialog>
}

export function JoinTeam({ joined }: Props) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="team-trigger" onClick={() => setOpen(true)}>
      <UserPlus/>Alătură-te echipei
    </button>
    {open && <JoinDialog close={() => setOpen(false)} joined={slug => {
      setOpen(false)
      joined(slug)
    }} />}
  </>
}
