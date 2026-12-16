import { newId } from '../../shared/id'
import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import type { WorkspaceProps } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import { asLei } from '../menu/model'
import { routes, setRouting } from './api'
import { lei, parseAmount, stations, type Route, type Station } from './model'
import { FeedStatus, useFeed, useSave } from './useFeed'

type Option = { key: string, id?: string, name: string, price: string }
type Props = { product: Route, changed: boolean, close: () => void, refresh: () => void }

function EditRoute({ product, changed, close, refresh }: Props) {
  const [station, setStation] = useState(product.station)
  const [options, setOptions] = useState<Option[]>(() => product.modifiers.map(option => ({
    key: option.id, id: option.id, name: option.name, price: asLei(option.price_bani),
  })))
  const [validation, setValidation] = useState('')
  const { busy, error, save } = useSave(refresh)

  function update(key: string, patch: Partial<Option>) {
    setOptions(rows => rows.map(row => row.key === key ? { ...row, ...patch } : row))
    setValidation('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || changed) return
    const modifiers: { id?: string, name: string, price_bani: number }[] = []
    const names = new Set<string>()
    for (const option of options) {
      const name = option.name.trim()
      const price = parseAmount(option.price)
      const normalized = name.toLocaleLowerCase('ro-RO')
      if (!name || names.has(normalized)) return setValidation('Alege un nume distinct pentru fiecare opțiune.')
      if (price === null || price > 999999) return setValidation('Prețul suplimentar trebuie să fie între 0 și 9.999,99 lei.')
      names.add(normalized)
      modifiers.push({ ...(option.id ? { id: option.id } : {}), name, price_bani: price })
    }
    setValidation('')
    void save(() => setRouting(product.id, station, modifiers), close)
  }

  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title">{product.name}</h2>
    <form className="edit-form" onSubmit={submit}>
      <label>Unde se pregătește?
        <select value={station} disabled={busy} onChange={event => setStation(event.target.value as Station)}>
          {Object.entries(stations).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <p>Opțiunile apar la comandă. Pentru o opțiune gratuită, păstrează prețul 0.</p>
      {options.map((option, index) => <div key={option.key} className="ord-option">
        <label>Opțiunea {index + 1}
          <input required maxLength={60} value={option.name} disabled={busy}
            onChange={event => update(option.key, { name: event.target.value })} />
        </label>
        <label>Extra (lei)
          <input required inputMode="decimal" value={option.price} disabled={busy}
            onChange={event => update(option.key, { price: event.target.value })} />
        </label>
        <IconButton label={'Elimină opțiunea ' + (option.name || index + 1)} disabled={busy}
          onClick={() => { setOptions(options.filter(row => row.key !== option.key)); setValidation('') }}>
          <Trash2 />
        </IconButton>
      </div>)}
      {options.length < 30 && <button className="dv-secondary" type="button" disabled={busy}
        onClick={() => setOptions([...options, { key: newId(), name: '', price: '0' }])}>
        <Plus />Adaugă o opțiune
      </button>}
      {changed ? <p className="error" role="alert">Produsul s-a modificat între timp. Închide și verifică lista actualizată.</p>
        : (validation || error) && <p className="error" role="alert">{validation || error}</p>}
      <div className="dv-tools">
        <button className="primary" disabled={busy || changed}>{busy ? 'Se salvează…' : 'Salvează'}</button>
        <button type="button" className="back" onClick={close} disabled={busy}>Renunță</button>
      </div>
    </form>
  </Dialog>
}

const normalize = (text: string) => text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function Routing({ slug, board, refresh, revision }: WorkspaceProps) {
  const { data, error } = useFeed(routes, slug, revision)
  const [editing, setEditing] = useState<Route | null>(null)
  const [search, setSearch] = useState('')
  const [station, setStation] = useState('')
  if (!can(board, 'catalog')) return <p>Nu ai acces la configurarea catalogului.</p>
  if (!data) return <FeedStatus error={error} refresh={refresh} />
  if (!data.length) return <p className="dv-surface">Adaugă produse în catalog ca să alegi unde se pregătesc.</p>
  const term = normalize(search)
  const visible = data.filter(product => (!station || product.station === station) && normalize(product.name).includes(term))
  const current = data.find(product => product.id === editing?.id)
  return <section className="dv-section ord">
    <div className="dv-tools">
      <label>Caută un produs
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <label>Stație
        <select value={station} onChange={event => setStation(event.target.value)}>
          <option value="">Toate stațiile</option>
          {Object.entries(stations).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
    </div>
    {visible.length === 0 ? <p role="status">Niciun produs pentru selecția curentă.</p>
      : <ul className="dv-surface ord-list ord-routes">
        {visible.map(product => <li key={product.id}>
          <strong>{product.name}</strong>
          <span>{stations[product.station]}</span>
          <p className="ord-detail">{product.modifiers.length
            ? product.modifiers.map(option => option.name + (option.price_bani ? ' +' + lei(option.price_bani) : '')).join(' · ')
            : 'Fără opțiuni'}</p>
          <button className="dv-secondary" aria-label={'Editează ' + product.name} onClick={() => setEditing(product)}>Editează</button>
        </li>)}
      </ul>}
    {editing && <EditRoute product={editing} changed={JSON.stringify(editing) !== JSON.stringify(current)}
      close={() => setEditing(null)} refresh={refresh} />}
  </section>
}
