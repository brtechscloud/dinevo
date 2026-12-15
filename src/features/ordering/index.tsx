import { ShoppingBag } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { useSession } from '../auth'
import type { Menu } from '../menu/model'
import { Bill } from './Bill'
import { Cart } from './Cart'
import type { GuestSubmission } from './api'
import { Products } from './Products'
import { useGuestOrder } from './useGuestOrder'
import './ordering.css'

type Props = { slug: string, pointId: string, menu: Menu, productId?: string, clearProduct?: () => void }

function OrderUpdate({ submissions, open }: { submissions: GuestSubmission[], open: () => void }) {
  const relevant = submissions.filter(entry => entry.mine || entry.items.some(item => item.mine))
  const latest = relevant.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]
  if (!latest) return null
  const label = latest.status === 'pending' ? 'Comandă în verificare' : latest.status === 'accepted' ?
    'Comandă acceptată' : 'Comandă refuzată · Vezi motivul'
  return <span role="status">
    <button className="order-state" data-status={latest.status} onClick={open}>{label}</button>
  </span>
}

export function GuestOrder(props: Props) {
  const session = useSession()
  if (session === undefined) return null
  const storageKey = ['dinevo-order', props.slug, props.pointId, session?.id ?? 'guest'].join(':')
  return <GuestCart key={storageKey} {...props} storageKey={storageKey}/>
}

function GuestCart({ slug, pointId, menu, storageKey, productId, clearProduct }: Props & {storageKey: string}) {
  const order = useGuestOrder(storageKey, slug, pointId, productId)
  const { joined, panel, show, busy, unavailable, order: state } = order
  const locked = busy || order.syncing || unavailable
  const count = state?.cart.reduce((sum, item) => sum + item.quantity, 0) ?? 0
  const selected = menu.products.find(item => item.id === productId)
  const panels = [
    { id: 'products', label: 'Produse' },
    { id: 'cart', label: count ? 'Coș (' + count + ')' : 'Coș' },
    { id: 'bill', label: 'Comenzi și notă' },
  ] as const

  return <div className="guest-order">
    <button type="button" className="primary" onClick={() => show(count ? 'cart' : 'products')}>
      <ShoppingBag aria-hidden="true"/>{count ? 'Vezi coșul (' + count + ')' : 'Comandă'}
    </button>
    {joined && <button className="text-button" onClick={() => show('bill')}>Comenzi și notă</button>}
    {state && <OrderUpdate submissions={state.submissions} open={() => show('bill')} />}
    {panel && <Dialog close={() => {
      if (busy) return
      show()
      clearProduct?.()
    }}>
      <h2 id="dialog-title">{joined ? 'Comanda ta' : 'Comandă'}</h2>
      {order.error && <p role="alert" className="error">{order.error}</p>}
      {!joined ? <form className="order-section" onSubmit={event => {
        event.preventDefault()
        order.join(String(new FormData(event.currentTarget).get('pin')))
      }}>
        {selected && <p>Ai ales <strong>{selected.name}</strong>. Introdu PIN-ul pentru a alege cantitatea și opțiunile.</p>}
        <label>PIN de la personal
          <input name="pin" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required
            autoComplete="off" placeholder="6 cifre" disabled={busy}/>
        </label>
        <button className="primary" disabled={busy}>{busy ? 'Se verifică…' : 'Continuă'}</button>
      </form> : <>
        <nav className="order-panels" aria-label="Comanda ta">
          {panels.map(tab => <button key={tab.id} aria-pressed={tab.id === panel} disabled={busy}
            onClick={() => show(tab.id)}>{tab.label}</button>)}
        </nav>
        {unavailable && <div className="order-row">
          <span className="error" role="alert">Nu am putut actualiza comanda.</span>
          <button className="text-button" onClick={order.refresh}>Reîncearcă</button>
        </div>}
        {!state ? !unavailable && <p role="status">Se actualizează comanda…</p>
          : panel === 'products' ? <Products menu={menu} productId={productId} busy={locked} add={order.add}/>
          : panel === 'cart' ? <Cart items={state.cart} busy={locked} addMore={() => show('products')}
              change={order.change} submit={order.submit}/>
          : <Bill order={state}/>}
      </>}
    </Dialog>}
  </div>
}
