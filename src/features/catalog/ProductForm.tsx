import { useState, type FormEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { asBani, asLei, type Menu, type Product } from '../menu/model'
import { moveProduct, saveProduct } from './api'
import { OrderControls, Remove, Save, type EditorActions } from './controls'

type Props = {
  menu: Menu
  product?: Product
  categoryId?: string
  actions: EditorActions
}

function isImageUrl(value: string) {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password
}

export function ProductForm({ menu, product, categoryId, actions }: Props) {
  const [name, setName] = useState(product?.name ?? '')
  const [category, setCategory] = useState(product?.category_id ?? categoryId ?? menu.categories[0].id)
  const [price, setPrice] = useState(product ? asLei(product.price_bani) : '')
  const [portion, setPortion] = useState(product?.portion ?? '')
  const [available, setAvailable] = useState(product?.available ?? true)
  const [description, setDescription] = useState(product?.description ?? '')
  const [url, setUrl] = useState(product?.image_url ?? '')
  const [removeSample, setRemoveSample] = useState(false)

  const values = {
    name: name.trim(), category_id: category, price_bani: asBani(price), available,
    description: description.trim(), portion: portion.trim(), image_url: url.trim() || null,
  }
  const fields = Object.keys(values) as Array<keyof typeof values>
  const dirty = !product || removeSample || fields.some(key => product[key] !== values[key])
  const siblings = menu.products.filter(item => item.category_id === product?.category_id)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dirty) return
    if (!values.name) return actions.setError('Introdu numele produsului.')
    if (!values.price_bani) return actions.setError('Introdu un preț între 0,01 și 9999,99 lei, cu cel mult două zecimale.')
    if (values.image_url && !isImageUrl(values.image_url)) return actions.setError('Folosește o adresă HTTPS pentru fotografie.')
    actions.run(() => saveProduct(product, values, removeSample),
      product ? 'Produs actualizat.' : 'Produs adăugat.')
  }

  return <form className="edit-form catalog-form" onSubmit={submit} onChange={() => actions.setError('')}>
    <label>Nume produs
      <input required maxLength={100} value={name} onChange={event => setName(event.target.value)} />
    </label>
    <label>Categorie
      <span className="select-field">
        <select aria-label="Categorie" value={category} required onChange={event => setCategory(event.target.value)}>
          {menu.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <ChevronDown aria-hidden="true"/>
      </span>
    </label>
    <div className="catalog-pair">
      <label>Preț (lei)
        <input required inputMode="decimal" maxLength={8} value={price} placeholder="0,00"
          onFocus={event => event.currentTarget.select()} onChange={event => setPrice(event.target.value)} />
      </label>
      <label>Cantitate
        <input maxLength={40} placeholder="180 ml" value={portion} onChange={event => setPortion(event.target.value)} />
      </label>
    </div>
    <label className="stock"><input type="checkbox" checked={available} onChange={event => setAvailable(event.target.checked)} />
      Disponibil în meniu</label>
    <label>Descriere
      <textarea maxLength={500} rows={2} value={description} onChange={event => setDescription(event.target.value)} />
    </label>
    <label>URL fotografie
      <input type="url" maxLength={2048} placeholder="https://" value={url} onChange={event => setUrl(event.target.value)} />
    </label>
    {product?.sample_image != null && !url.trim() && <label className="stock">
      <input type="checkbox" checked={!removeSample} onChange={event => setRemoveSample(!event.target.checked)} />
      Păstrează fotografia din exemplu
    </label>}
    <Save actions={actions} disabled={!dirty} create={product ? undefined : 'Adaugă produsul'} />
    {product && <div className="catalog-tools">
      <OrderControls name={product.name} index={siblings.findIndex(item => item.id === product.id)}
        length={siblings.length} disabled={dirty}
        move={direction => actions.run(() => moveProduct(product.id, direction), 'Ordinea produselor a fost actualizată.')} />
      <Remove label="Șterge produsul" onClick={() => actions.confirmRemoval(product)} />
    </div>}
  </form>
}
