import { useRef, useState } from 'react'
import { Dialog } from '../../shared/ui/Dialog'
import type { Menu, Product } from '../menu/model'
import { removeCategory, removeProduct, renameVenue } from './api'
import { CategoryEditor, NameForm } from './Names'
import { ProductForm } from './ProductForm'
import type { EditorActions } from './controls'
import './catalog.css'

export type CatalogTarget =
  | { kind: 'product', product?: Product, categoryId?: string }
  | { kind: 'categories' }
  | { kind: 'venue' }

type Props = {
  menu: Menu
  target: CatalogTarget
  close: () => void
  saved: (message: string) => void
}

export function CatalogDialog({ menu, target, close, saved }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [removal, setRemoval] = useState<{ id: string, name: string }>()
  const trigger = useRef<HTMLElement | null>(null)
  const isProduct = target.kind === 'product' && menu.categories.length > 0
  const title = target.kind === 'venue' ? 'Numele localului'
    : isProduct ? (target.product ? 'Editează produsul' : 'Produs nou') : 'Categorii'

  async function run(operation: () => Promise<void>, message: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Modificarea nu a fost confirmată.')
      setBusy(false)
      return
    }
    saved(message)
  }

  const actions: EditorActions = {
    busy, error, setError, run,
    confirmRemoval(item) {
      trigger.current = document.activeElement as HTMLElement
      setError('')
      setRemoval(item)
    },
  }

  function dismiss() {
    if (busy) return
    if (!removal) return close()
    setRemoval(undefined)
    setError('')
    requestAnimationFrame(() => trigger.current?.focus())
  }

  return <Dialog close={dismiss}>
    <h2 id="dialog-title">{removal ? (isProduct ? 'Ștergi produsul?' : 'Ștergi categoria?') : title}</h2>
    <fieldset className="catalog-fields" disabled={busy} aria-busy={busy}>
      <div hidden={!!removal}>
        {target.kind === 'venue'
          ? <NameForm label="Nume local" limit={80} initial={menu.name} actions={actions}
              save={name => run(() => renameVenue(name), 'Numele localului a fost actualizat.')} />
          : isProduct
            ? <ProductForm menu={menu} product={target.product} categoryId={target.categoryId} actions={actions} />
            : <CategoryEditor menu={menu} actions={actions}/>}
      </div>
      {removal && <div className="catalog-confirm">
        <p role="alert">Vei elimina definitiv „{removal.name}” din meniu.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="catalog-tools">
          <button autoFocus type="button" className="text-button" onClick={dismiss}>Anulează</button>
          <button type="button" className="primary" onClick={() => run(
            () => isProduct ? removeProduct(removal.id) : removeCategory(removal.id),
            isProduct ? 'Produs șters.' : 'Categorie ștearsă.',
          )}>{busy ? 'Se șterge…' : 'Șterge definitiv'}</button>
        </div>
      </div>}
    </fieldset>
  </Dialog>
}
