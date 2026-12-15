import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { UserPlus } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { joinStaff } from './api'
import { useAction } from './useAction'

type Props = { joined: (slug: string) => void }

function JoinDialog({ joined, close }: Props & { close: () => void }) {
  const { busy, error, run, clear } = useAction()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const code = String(form.get('invite')).trim()
    const name = String(form.get('name')).trim()
    run(() => joinStaff(code, name), joined)
  }

  return <Dialog close={() => !busy && close()}>
    <h2 id="dialog-title">Invitație în echipă</h2>
    <form className="edit-form" onSubmit={submit} autoComplete="off" onChange={clear}>
      <label>Cod de invitație
        <input required name="invite" spellCheck={false} autoCapitalize="none" disabled={busy}
          pattern="\s*[A-Fa-f0-9]{32}\s*" title="Codul conține 32 de caractere." />
      </label>
      <label>Nume afișat
        <input required name="name" pattern=".*\S.*" maxLength={60} disabled={busy} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy} type="submit">
        {busy ? 'Se verifică…' : 'Intră în echipă'}
      </button>
    </form>
  </Dialog>
}

export function JoinTeam({ joined }: Props) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="team-trigger" onClick={() => setOpen(true)}>
      <UserPlus/>Alătură-te echipei
    </button>
    {open && createPortal(<JoinDialog close={() => setOpen(false)} joined={slug => {
      setOpen(false)
      joined(slug)
    }} />, document.body)}
  </>
}
