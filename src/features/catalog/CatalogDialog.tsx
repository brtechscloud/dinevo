import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../../shared/ui/Dialog'
import type { Menu } from '../menu/model'
import { catalogFor, RefreshRequired } from './api'
import { changesSince } from './changes'
import { CategoryEditor, NameForm } from './Names'
import { ProductForm } from './ProductForm'
import type { EditorActions } from './controls'
import './catalog.css'

export type CatalogTarget =
  | { kind: 'product', productId?: string, categoryId?: string }
  | { kind: 'categories' }
  | { kind: 'venue' }

type Props = {
  menu: Menu
  target: CatalogTarget
  close: () => void
  saved: (message: string) => void
  refreshing: boolean
  syncError: string
  refresh: () => void
}

export function CatalogDialog({ menu: latest, target, close, saved, refreshing, syncError, refresh }: Props) {
  const [menu, setMenu] = useState(latest)
  const api = catalogFor(menu.revision)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [recovery, setRecovery] = useState('')
  const review = useRef<HTMLDivElement>(null)
  const fields = useRef<HTMLFieldSetElement>(null)
  const [removal, setRemoval] = useState<{ id: string, name: string }>()
  const trigger = useRef<HTMLElement | null>(null)
  const isProduct = target.kind === 'product'
  const product = isProduct ? menu.products.find(item => item.id === target.productId) : undefined
  const needsReview = menu.revision !== latest.revision || Boolean(recovery)
  const locked = refreshing || Boolean(syncError) || needsReview
  const missing = isProduct && (target.productId
    ? !latest.products.some(item => item.id === target.productId)
    : latest.categories.length === 0)
  const title = target.kind === 'venue' ? 'Numele localului'
    : isProduct ? (target.productId ? 'Editează produsul' : 'Produs nou') : 'Categorii'

  useEffect(() => {
    if (locked && !refreshing) review.current?.focus()
  }, [locked, refreshing])

  function acceptLatest() {
    setRemoval(undefined)
    setError('')
    setMenu(latest)
    setRecovery('')
    requestAnimationFrame(() => fields.current?.querySelector('input')?.focus())
  }

  async function run(operation: () => Promise<void>, message: string) {
    if (busy || locked || missing) return
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (reason) {
      if (reason instanceof RefreshRequired || !(reason instanceof Error)) {
        setRemoval(undefined)
        setRecovery(reason instanceof Error ? reason.message : 'Nu am primit confirmarea salvării.')
        refresh()
      } else {
        setError(reason.message)
      }
      setBusy(false)
      return
    }
    saved(message)
  }

  const actions: EditorActions = {
    api, busy, error, setError, run,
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

  const changes = needsReview && !refreshing && !syncError ? changesSince(menu, latest, product) : []

  return <Dialog close={dismiss}>
    <h2 id="dialog-title">{removal ? (isProduct ? 'Ștergi produsul?' : 'Ștergi categoria?') : title}</h2>
    {locked && <div className="catalog-review" tabIndex={-1} ref={review}>
      <p role="alert">{recovery || (needsReview ? 'Meniul s-a schimbat între timp.' : syncError)}</p>
      {refreshing ? <p role="status">Se verifică meniul…</p> : syncError ? <>
        {recovery && <p>{syncError}</p>}
        <button className="text-button" onClick={refresh}>Reîncearcă citirea</button>
      </> : <>
        {changes.length > 0 && <ul>{changes.map((change, i) => <li key={i}>{change}</li>)}</ul>}
        {missing ? <>
          {!product && <p>Nu mai există categorii pentru acest produs.</p>}
          <button className="text-button" onClick={close}>Înapoi la meniu</button>
        </> : <>
          <p>Actualizează formularul, apoi verifică ce vrei să salvezi. Câmpurile editate de tine se păstrează.</p>
          <button className="text-button" onClick={acceptLatest}>Actualizează formularul</button>
        </>}
      </>}
    </div>}
    <fieldset ref={fields} className="catalog-fields" disabled={busy || locked} aria-busy={busy || refreshing}>
      <div hidden={!!removal}>
        {target.kind === 'venue'
          ? <NameForm label="Nume local" limit={80} initial={menu.name} actions={actions}
              save={name => run(() => api.renameVenue(name), 'Numele localului a fost actualizat.')} />
          : isProduct
            ? <ProductForm menu={menu} product={product} categoryId={target.categoryId} actions={actions} />
            : <CategoryEditor menu={menu} actions={actions}/>}
      </div>
      {removal && <div className="catalog-confirm">
        <p role="alert">Vei elimina definitiv „{removal.name}” din meniu.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="catalog-tools">
          <button autoFocus type="button" className="text-button" onClick={dismiss}>Anulează</button>
          <button type="button" className="primary" onClick={() => run(
            () => isProduct ? api.removeProduct(removal.id) : api.removeCategory(removal.id),
            isProduct ? 'Produs șters.' : 'Categorie ștearsă.',
          )}>{busy ? 'Se șterge…' : 'Șterge definitiv'}</button>
        </div>
      </div>}
    </fieldset>
  </Dialog>
}
