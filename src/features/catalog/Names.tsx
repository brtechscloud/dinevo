import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import type { Category, Menu } from '../menu/model'
import { OrderControls, Remove, Save, type EditorActions } from './controls'

type NameFormProps = {
  label: string
  initial?: string
  limit: number
  actions: EditorActions
  save: (name: string) => void
  missing?: boolean
}

export function NameForm({ label, initial = '', limit, actions, save, missing }: NameFormProps) {
  const [draft, setDraft] = useState<string>()
  const name = draft ?? initial
  const value = name.trim()
  const disabled = missing || !value || value === initial
  return <form className="edit-form catalog-form" onSubmit={event => {
    event.preventDefault()
    if (!disabled) save(value)
  }}>
    <label>{label}
      <input value={name} required readOnly={missing} maxLength={limit} onChange={event => {
        const next = event.target.value
        setDraft(next === initial ? undefined : next)
        actions.setError('')
      }} />
    </label>
    {missing ? <p role="alert">Categoria a fost ștearsă. Poți copia numele înainte de a reveni la listă.</p> :
      <Save actions={actions} disabled={disabled} create={initial ? undefined : 'Adaugă categoria'} />}
  </form>
}

export function CategoryEditor({ menu, actions }: { menu: Menu, actions: EditorActions }) {
  const [selected, setSelected] = useState<Category>()
  const editing = menu.categories.find(item => item.id === selected?.id)
  const missing = Boolean(selected && !editing)
  const counts = new Map<string, number>()
  for (const product of menu.products) {
    counts.set(product.category_id, (counts.get(product.category_id) ?? 0) + 1)
  }
  const filled = editing && counts.has(editing.id)
  function select(category?: Category) {
    actions.setError('')
    setSelected(category)
  }

  return <div className="catalog-categories">
    {selected && <button className="text-button" type="button" onClick={() => select()}>Înapoi la categorii</button>}
    <NameForm key={selected?.id ?? 'new'} label={selected ? 'Nume categorie' : 'Categorie nouă'}
      initial={editing?.name ?? selected?.name} limit={50} actions={actions} missing={missing}
      save={name => actions.run(() => actions.api.saveCategory(editing?.id, name),
        editing ? 'Categorie redenumită.' : 'Categorie adăugată.')} />
    {missing ? null : editing ? <div className="catalog-tools">
      {filled
        ? <p>Poți șterge categoria după ce muți produsele.</p>
        : <Remove label="Șterge categoria" onClick={() => actions.confirmRemoval(editing)} />}
    </div> : <ul>
      {menu.categories.map((category, index) => {
        const count = counts.get(category.id) ?? 0
        return <li key={category.id}>
          <div className="catalog-category">
            <strong>{category.name}</strong>
            <span>{count} {count === 1 ? 'produs' : 'produse'}</span>
          </div>
          <OrderControls name={category.name} index={index} length={menu.categories.length}
            move={direction => actions.run(() => actions.api.moveCategory(category.id, direction), 'Ordinea categoriilor a fost actualizată.')} />
          <IconButton label={'Editează categoria ' + category.name}
            onClick={() => select(category)}><Pencil/></IconButton>
        </li>
      })}
    </ul>}
  </div>
}
