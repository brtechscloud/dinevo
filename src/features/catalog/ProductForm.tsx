import { useState, type FormEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { asBani, asLei, type Menu, type Product } from '../menu/model'
import { ProductMedia, useProductMedia } from '../media'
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
  // Keep only local changes. After review, untouched fields follow the new snapshot.
  const initial = {
    name: product?.name ?? '', category: product?.category_id ?? categoryId ?? menu.categories[0]?.id,
    price: product ? asLei(product.price_bani) : '', portion: product?.portion ?? '',
    available: product?.manual_available ?? true, description: product?.description ?? '', url: product?.image_url ?? '',
  }
  const [draft, setDraft] = useState<Partial<typeof initial>>({})
  const { name, category, price, portion, available, description, url } = { ...initial, ...draft }
  const validCategory = menu.categories.some(item => item.id === category)
  const [removeSample, setRemoveSample] = useState(false)
  const media = useProductMedia(product?.id)

  function change<K extends keyof typeof initial>(field: K, value: typeof initial[K]) {
    const next = { ...draft, [field]: value }
    if (value === initial[field]) delete next[field]
    setDraft(next)
  }

  const values = {
    name: name.trim(), category_id: category, price_bani: asBani(price), manual_available: available,
    description: description.trim(), portion: portion.trim(), image_url: url.trim() || null,
  }
  const fields = Object.keys(values) as Array<keyof typeof values>
  const dirty = !product || removeSample || media.change !== undefined || fields.some(key => product[key] !== values[key])
  const siblings = menu.products.filter(item => item.category_id === product?.category_id)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dirty || media.busy) return
    if (!values.name) return actions.setError('Introdu numele produsului.')
    if (!validCategory) return actions.setError('Alege o categorie disponibilă.')
    if (!values.price_bani) return actions.setError('Introdu un preț între 0,01 și 9999,99 lei, cu cel mult două zecimale.')
    if (values.image_url && !isImageUrl(values.image_url)) return actions.setError('Folosește o adresă HTTPS pentru fotografie.')
    if (product) {
      // Whitespace and equivalent price formats must not pin stale server values.
      const edits = { ...draft }
      if (values.price_bani === product.price_bani) delete edits.price
      if (values.name === product.name) delete edits.name
      if (values.description === product.description) delete edits.description
      if (values.portion === product.portion) delete edits.portion
      if (values.image_url === product.image_url) delete edits.url
      if (values.category_id === product.category_id) delete edits.category
      if (values.manual_available === product.manual_available) delete edits.available
      setDraft(edits)
    }
    actions.run(() => actions.api.saveProduct(product, values, removeSample, media.change),
      product ? 'Produs actualizat.' : 'Produs adăugat.')
  }

  return <form className="edit-form catalog-form" onSubmit={submit} onChange={() => actions.setError('')}>
    <label>Nume produs
      <input required maxLength={100} value={name} onChange={event => change('name', event.target.value)} />
    </label>
    <label>Categorie
      <span className="select-field">
        <select aria-label="Categorie" value={validCategory ? category : ''} required onChange={event => change('category', event.target.value)}>
          {!validCategory && <option value="" disabled>Alege o categorie</option>}
          {menu.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <ChevronDown aria-hidden="true"/>
      </span>
    </label>
    <div className="catalog-pair">
      <label>Preț (lei)
        <input required inputMode="decimal" maxLength={8} value={price} placeholder="0,00"
          onFocus={event => event.currentTarget.select()} onChange={event => change('price', event.target.value)} />
      </label>
      <label>Cantitate
        <input maxLength={40} placeholder="180 ml" value={portion} onChange={event => change('portion', event.target.value)} />
      </label>
    </div>
    <div className="catalog-stock">
      <label className="stock"><input type="checkbox" checked={available} onChange={event => change('available', event.target.checked)} />
        Disponibil în meniu</label>
      <small>{!available ? 'Oprit manual, indiferent de stoc.' :
        !product?.auto_stock ? 'Control manual. Poți activa verificarea stocului la Rețete, în Gestiune.' :
        product.manual_available && !product.available ? 'Epuizat. Stocul nu ajunge pentru o porție.' :
        'Stocul disponibil din loturile neexpirate din bucătărie și bar limitează disponibilitatea produsului cu rețetă.'}</small>
    </div>
    <label>Descriere
      <textarea maxLength={500} rows={2} value={description} onChange={event => change('description', event.target.value)} />
    </label>
    <ProductMedia media={media} />
    <label>URL de rezervă (opțional)
      <input type="url" maxLength={2048} placeholder="https://" value={url} onChange={event => change('url', event.target.value)} />
      <small>Adresa sau fotografia din exemplu se folosește când nu ai o fotografie încărcată.</small>
    </label>
    {product?.sample_image != null && !url.trim() && <label className="stock">
      <input type="checkbox" checked={!removeSample} onChange={event => setRemoveSample(!event.target.checked)} />
      Păstrează fotografia din exemplu
    </label>}
    <Save actions={actions} disabled={!dirty || media.busy} create={product ? undefined : 'Adaugă produsul'} />
    {product && <div className="catalog-tools">
      <OrderControls name={product.name} index={siblings.findIndex(item => item.id === product.id)}
        length={siblings.length} disabled={dirty || media.busy}
        move={direction => actions.run(() => actions.api.moveProduct(product.id, direction), 'Ordinea produselor a fost actualizată.')} />
      <Remove label="Șterge produsul" onClick={() => actions.confirmRemoval(product)} />
    </div>}
  </form>
}
