import { lazy, Suspense, useCallback, useState } from 'react'
import { ListTree, Plus, Store } from 'lucide-react'
import { PRODUCT_NAME } from '../shared/product'
import { Notice, Problem, Waiting } from '../shared/ui/Feedback'
import { MenuHeader } from '../features/menu/MenuHeader'
import { CategoryFilter, MenuSearch } from '../features/menu/Filters'
import { ProductCard } from '../features/menu/ProductCard'
import { MediaThumbnails } from '../features/media'
import { filterProducts } from '../features/menu/model'
import { useMenu } from '../features/menu/useMenu'
import type { CatalogTarget } from '../features/catalog'
import '../features/menu/menu.css'
import './manager.css'

const CatalogDialog = lazy(() => import('../features/catalog').then(module => ({ default: module.CatalogDialog })))
const QRDialog = lazy(() => import('../features/qr/QRDialog').then(module => ({ default: module.QRDialog })))
const GuestService = lazy(() => import('../features/guest').then(module => ({ default: module.GuestService })))
const GuestOrder = lazy(() => import('../features/ordering').then(module => ({ default: module.GuestOrder })))
const GuestBooking = lazy(() => import('../features/booking').then(module => ({ default: module.GuestBooking })))

type Props = { slug: string, onLogout?: () => void, pointId?: string, canRenameVenue?: boolean }

export function MenuPage({ slug, onLogout, pointId, canRenameVenue }: Props) {
  const { menu, error, refreshing, refresh } = useMenu(slug, Boolean(onLogout))
  const [category, select] = useState<string>()
  const [query, search] = useState('')
  const [orderProduct, setOrderProduct] = useState<string>()
  const clearProduct = useCallback(() => setOrderProduct(undefined), [])
  const [target, setTarget] = useState<CatalogTarget | {kind: 'qr'}>()
  const [notice, setNotice] = useState('')
  const dismiss = useCallback(() => setNotice(''), [])
  const close = () => setTarget(undefined)

  if (!menu) return error ? <Problem message={error} retry={refresh} /> : <Waiting />
  const locked = refreshing || Boolean(error)
  const current = menu.categories.find(item => item.id === category)?.id
  const populated = new Set(menu.products.map(item => item.category_id))
  const categories = onLogout ? menu.categories : menu.categories.filter(c => populated.has(c.id))
  const matches = filterProducts(menu.products, current, query)

  function clearFilters() {
    search('')
    select(undefined)
  }

  function saved(message: string) {
    close()
    setNotice(message)
    if (target?.kind === 'product') clearFilters()
    refresh()
  }

  function edit(next: CatalogTarget) {
    if (locked) return
    dismiss()
    setTarget(next)
  }

  return <>
    <MenuHeader menu={menu} onQR={() => setTarget({kind: 'qr'})} onLogout={onLogout} canManageLocations={canRenameVenue} />
    <main className="wrap menu">
      {!onLogout && !pointId && <Suspense fallback={null}><GuestBooking slug={slug} /></Suspense>}
      {pointId && <Suspense fallback={null}><GuestService slug={slug} pointId={pointId} /></Suspense>}
      {pointId && <Suspense fallback={null}><GuestOrder slug={slug} pointId={pointId} menu={menu}
        productId={orderProduct} clearProduct={clearProduct} /></Suspense>}
      <div className={onLogout ? 'title-row managing' : 'title-row'}>
        <h1>{onLogout ? 'Editează meniul' : 'Meniu'}</h1>
        <MenuSearch value={query} change={search} />
      </div>
      {locked && (!target || target.kind === 'qr') && <div className="menu-sync">
        {error ? <>
          <p role="alert">{notice} Lista afișată poate fi veche. {error}</p>
          <button className="text-button" onClick={refresh}>Reîncarcă lista</button>
        </> : <p role="status">{notice} Se actualizează lista…</p>}
      </div>}
      {onLogout && <div className="manager-tools">
        <button className="primary" disabled={!categories.length} aria-disabled={locked || !categories.length}
          onClick={() => edit({kind: 'product', categoryId: current})}><Plus />Adaugă produs</button>
        <button aria-disabled={locked} onClick={() => edit({kind: 'categories'})}><ListTree />Categorii</button>
        {canRenameVenue && <button aria-disabled={locked} onClick={() => edit({kind: 'venue'})}><Store />Nume local</button>}
      </div>}
      {categories.length > 0 && <CategoryFilter categories={categories} selected={current} select={select} />}
      <MediaThumbnails slug={slug} kind="product" revision={menu.revision}>
        <section className="dishes" aria-label="Produse">
          {matches.map(item => <ProductCard key={item.id} item={item}
            onOrder={pointId && !onLogout ? setOrderProduct : undefined}
            locked={locked} onEdit={onLogout ? () => edit({kind: 'product', productId: item.id}) : undefined} />)}
        </section>
      </MediaThumbnails>
      {!matches.length && <div className="empty" role="status">
        <p>{!menu.products.length
          ? onLogout && !categories.length ? 'Creează prima categorie.' : 'Meniul nu are produse încă.'
          : 'Niciun produs pentru selecția ta.'}</p>
        {(query || current) && <button className="text-button" onClick={clearFilters}>Arată tot meniul</button>}
      </div>}
    </main>
    <footer className="wrap">
      <span>{slug === 'miez' ? 'Miez este o cafenea fictivă. Meniu demonstrativ.' : menu.name}</span>
      <span>Meniu prin {PRODUCT_NAME}</span>
    </footer>
    <Suspense fallback={<div className="notice" role="status">Se încarcă…</div>}>
      {target?.kind === 'qr' ? <QRDialog name={menu.name} slug={slug} pointId={pointId} close={close} /> :
        onLogout && target && <CatalogDialog menu={menu} target={target} close={close} saved={saved}
          refreshing={refreshing} syncError={error} refresh={refresh} />}
    </Suspense>
    {notice && !target && !locked && <Notice message={notice} dismiss={dismiss} />}
  </>
}
