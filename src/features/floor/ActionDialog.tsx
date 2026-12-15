import { useState, type FormEvent, type ReactNode } from 'react'
import { Dialog } from '../../shared/ui/Dialog'

export type DialogProps = { close: () => void, refresh: () => void }

type Props = DialogProps & {
  title: string
  children: ReactNode
  action: string
  submit: (fields: FormData) => Promise<void>
  disabled?: boolean
  danger?: boolean
  secondary?: ReactNode
}

export function ActionDialog({ title, children, close, refresh, submit, action, disabled, danger, secondary }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || disabled) return
    setBusy(true)
    setError('')
    try {
      await submit(new FormData(event.currentTarget))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am putut confirma modificarea.')
    } finally {
      setBusy(false)
      refresh()
    }
  }

  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title">{title}</h2>
    <form onSubmit={save} aria-busy={busy}>
      <fieldset className="floor-fields" disabled={busy}>
        {children}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dv-tools floor-actions">
          {secondary ?? <button type="button" className="text-button" onClick={close}>Anulează</button>}
          <button type="submit" className={danger ? 'primary floor-danger' : 'primary'} disabled={disabled}>
            {busy ? 'Se salvează…' : action}
          </button>
        </div>
      </fieldset>
    </form>
  </Dialog>
}
