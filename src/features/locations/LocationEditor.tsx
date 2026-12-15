import { useState, type FormEvent } from 'react'
import { Dialog } from '../../shared/ui/Dialog'
import { newId } from '../../shared/id'
import { destinations, save, type Edit } from './api'

type Props = { edit: Edit, close: () => void, saved: () => void }

export function LocationEditor({ edit, close, saved }: Props) {
  const [key] = useState(newId)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const org = edit.type === 'organization'
  const { venue } = edit
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await save(edit, new FormData(event.currentTarget), key)
      saved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Salvarea nu a fost confirmată.')
      setSaving(false)
    }
  }

  return <Dialog close={() => !saving && close()}>
    <h2 id="dialog-title">{org ? 'Numele organizației' : venue ? 'Setările locației' : 'Adaugă locație'}</h2>
    <form className="edit-form" onSubmit={submit}>
      <label>{org ? 'Organizație' : 'Numele locației'}
        <input name="name" required maxLength={80} defaultValue={org ? venue?.organization : venue?.name} />
      </label>
      {!org && <>
        <label>Adresă
          <input name="address" maxLength={180} placeholder="Stradă, număr, localitate" defaultValue={venue?.address} />
        </label>
        <label>Ecran de pornire pentru echipă
          <select name="home" defaultValue={venue?.home ?? 'sala'}>
            {Object.entries(destinations).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        {!venue && <p>Locația va avea propriul meniu gol, plan și echipă.</p>}
      </>}
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" disabled={saving}>{saving ? 'Se salvează…' : venue ? 'Salvează' : 'Creează locația'}</button>
    </form>
  </Dialog>
}
