import { useState, type FormEvent } from 'react'
import { Building2, Layers, Plus, Trash2 } from 'lucide-react'
import { Dialog } from '../../../shared/ui/Dialog'
import { IconButton } from '../../../shared/ui/IconButton'
import { newId } from '../../../shared/id'
import { newLevel, spaceKinds } from './model'
import type { Level, Plan, Space } from './types'

type Props = {
  plan: Plan
  space: Space
  level: Level
  editing: boolean
  change: (plan: Plan) => void
  focus: (id: string) => void
}

export function Levels({ plan, space, level, editing, change, focus }: Props) {
  const [dialog, open] = useState<'space' | 'level' | 'remove'>()
  const [error, setError] = useState('')
  const levels = plan.levels.filter(l => l.spaceId === space.id)
  const last = levels.length === 1
  const addingSpace = dialog === 'space'
  const full = plan.levels.length >= 30

  function close() {
    setError('')
    open(undefined)
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    const siblings = addingSpace ? plan.spaces : levels
    if (!name || siblings.some(s => s.name.toLocaleLowerCase('ro') === name.toLocaleLowerCase('ro'))) {
      setError('Alege un nume distinct.')
      return
    }
    const group = addingSpace ? { id: newId(), kind: form.get('kind') as Space['kind'], name } : space
    const next = newLevel(group.id, addingSpace ? 'Parter' : name)
    change({ spaces: addingSpace ? [...plan.spaces, group] : plan.spaces, levels: [...plan.levels, next] })
    focus(next.id)
    close()
  }

  function remove() {
    const rest = plan.levels.filter(l => l.id !== level.id)
    if (!rest.length) return
    change({ spaces: last ? plan.spaces.filter(s => s.id !== space.id) : plan.spaces, levels: rest })
    focus((rest.find(l => l.spaceId === space.id) ?? rest[0]).id)
    close()
  }

  return <div className="map-levels">
    <div>
      <Building2 aria-hidden />
      <select aria-label="Spațiu" value={space.id} onChange={event => {
        const first = plan.levels.find(l => l.spaceId === event.target.value)
        if (first) focus(first.id)
      }}>
        {plan.spaces.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}
      </select>
      {editing && <IconButton label="Adaugă spațiu" disabled={full} onClick={() => open('space')}><Plus /></IconButton>}
    </div>
    <div>
      <Layers aria-hidden />
      <select aria-label="Nivel" value={level.id} onChange={event => focus(event.target.value)}>
        {levels.map(l => <option value={l.id} key={l.id}>{l.name}</option>)}
      </select>
      {editing && <IconButton label="Adaugă nivel" disabled={full} onClick={() => open('level')}><Plus /></IconButton>}
    </div>
    {editing && plan.levels.length > 1 && <IconButton label={last ? 'Elimină spațiul' : 'Elimină nivelul'}
      onClick={() => open('remove')}><Trash2 /></IconButton>}
    {dialog === 'remove' ? <Dialog close={close}>
      <h2 id="dialog-title">Elimini {last ? space.name : level.name}?</h2>
      <p>Ștergi desenul {last ? 'spațiului' : 'nivelului'}. Punctele rămân în listă, cu toate vizitele și codurile QR.</p>
      <button className="primary floor-danger" onClick={remove}>Elimină din plan</button>
      <button className="back" onClick={close}>Anulează</button>
    </Dialog> : dialog && <Dialog close={close}>
      <h2 id="dialog-title">{addingSpace ? 'Adaugă spațiu' : 'Adaugă nivel'}</h2>
      <form className="edit-form" onSubmit={add}>
        {addingSpace && <label>Tipul spațiului
          <select name="kind">
            {Object.entries(spaceKinds).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select>
        </label>}
        <label>{addingSpace ? 'Numele spațiului' : 'Nivel în ' + space.name}
          <input required name="name" maxLength={48} placeholder={addingSpace ? 'Restaurant, Pensiune, Terasă' : 'Etaj 1'} />
        </label>
        {addingSpace && <p>Primul nivel se numește „Parter”. Îi poți schimba numele în plan.</p>}
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary">Adaugă</button>
      </form>
    </Dialog>}
  </div>
}
