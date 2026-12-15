import { lazy, Suspense, useCallback, useState } from 'react'
import { ListTree, Plus, Store } from 'lucide-react'
import { Notice, Problem, Waiting } from '../shared/ui/Feedback'
import { MenuHeader } from '../features/menu/MenuHeader'
import { CategoryFilter, MenuSearch } from '../features/menu/Filters'
import { ProductCard } from '../features/menu/ProductCard'
import { filterProducts } from '../features/menu/model'
import { useMenu } from '../features/menu/useMenu'
import type { CatalogTarget } from '../features/catalog'
import '../features/menu/menu.css'
import './manager.css'

const CatalogDialog = lazy(() => import('../features/catalog').then(module => ({ default: module.CatalogDialog })))
const QRDialog = lazy(() => import('../features/qr/QRDialog').then(module => ({ default: module.QRDialog })))
const GuestService = lazy(() => import('../features/guest').then(module => ({ default: module.GuestService })))

type Props = { slug: string, onLogout?: () => void, pointId?: string }

export function MenuPage({ slug, onLogout, pointId }: Props) {
  const { menu, error, refresh } = useMenu(slug, Boolean(onLogout))
  const [category, select] = useState<string>()
  const [query, search] = useState('')
  const [target, setTarget] = useState<CatalogTarget | {kind: 'qr'}>()
  const [notice, setNotice] = useState('')
  const dismiss = useCallback(() => setNotice(''), [])
  const close = () => setTarget(undefined)

  if (error) return <Problem message={error} />
  if (!menu) return <Waiting />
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

  return <>
    <MenuHeader menu={menu} onQR={() => setTarget({kind: 'qr'})} onLogout={onLogout} />
    <main className="wrap menu">
      {pointId && <Suspense fallback={null}><GuestService slug={slug} pointId={pointId} /></Suspense>}
      <div className={onLogout ? 'title-row managing' : 'title-row'}>
        <h1>{onLogout ? 'Editează meniul' : 'Meniu'}</h1>
        <MenuSearch value={query} change={search} />
      </div>
      {onLogout && <div className="manager-tools">
        <button className="primary" disabled={!categories.length}
          onClick={() => setTarget({kind: 'product', categoryId: current})}><Plus />Adaugă produs</button>
        <button onClick={() => setTarget({kind: 'categories'})}><ListTree />Categorii</button>
        <button onClick={() => setTarget({kind: 'venue'})}><Store />Nume local</button>
      </div>}
      {categories.length > 0 && <CategoryFilter categories={categories} selected={current} select={select} />}
      <section className="dishes" aria-label="Produse">
        {matches.map(item => <ProductCard key={item.id} item={item}
          onEdit={onLogout ? () => setTarget({kind: 'product', product: item}) : undefined} />)}
      </section>
      {!matches.length && <div className="empty" role="status">
        <p>{!menu.products.length
          ? onLogout && !categories.length ? 'Creează prima categorie.' : 'Meniul nu are produse încă.'
          : 'Niciun produs pentru selecția ta.'}</p>
        {(query || current) && <button className="text-button" onClick={clearFilters}>Arată tot meniul</button>}
      </div>}
    </main>
    <footer className="wrap">
      <span>{slug === 'miez' ? 'Miez este o cafenea fictivă. Meniu demonstrativ.' : menu.name}</span>
      <span>QR Menu Premium</span>
    </footer>
    <Suspense fallback={<div className="notice" role="status">Se încarcă…</div>}>
      {target?.kind === 'qr' ? <QRDialog name={menu.name} slug={slug} pointId={pointId} close={close} /> :
        onLogout && target && <CatalogDialog menu={menu} target={target} close={close} saved={saved} />}
    </Suspense>
    {notice && !target && <Notice message={notice} dismiss={dismiss} />}
  </>
}
