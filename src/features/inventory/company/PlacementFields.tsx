import { useEffect, useState } from 'react'
import { receivingStores } from './api'
import type { ReceivingStore } from './types'

export function useReceivingStores(slug: string, enabled = true) {
  const [stores, setStores] = useState<ReceivingStore[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const request = new AbortController()
    setStores([]); setError(''); setLoading(true)
    receivingStores(slug, request.signal).then(result => {
      if (!request.signal.aborted) setStores(result)
    }).catch(reason => {
      if (!request.signal.aborted) setError(reason instanceof Error ? reason.message : 'Depozitele nu sunt disponibile.')
    }).finally(() => { if (!request.signal.aborted) setLoading(false) })
    return () => request.abort()
  }, [slug, enabled, attempt])
  return { stores, error, loading, retry: () => retry(n => n + 1) }
}

export function PlacementFields({ storeId, lot, expires, referenceDate, stores, change }: {
  storeId: string, lot: string, expires: string, referenceDate: string, stores: ReceivingStore[],
  change: (patch: { storeId?: string, lot?: string, expires?: string }) => void
}) {
  const kitchen = stores.find(store => store.kind === 'kitchen')
  return <>
    <label>Depozit de recepție
      <select value={storeId} onChange={event => change({ storeId: event.target.value })}>
        <option value="">{kitchen ? kitchen.name + ' · implicit' : 'Bucătărie · implicit'}</option>
        {stores.filter(store => store.id !== kitchen?.id).map(store =>
          <option key={store.id} value={store.id}>{store.name}</option>)}
      </select>
    </label>
    <label>Cod lot, opțional<input maxLength={100} value={lot} onChange={event => change({ lot: event.target.value })} /></label>
    <label>Data expirării, opțional<input type="date" value={expires} onChange={event => change({ expires: event.target.value })} /></label>
    {expires && referenceDate && expires < referenceDate && <p className="error" role="status">
      Lotul este expirat la data recepției. Dacă refuzi marfa, exclude cantitatea din recepție și înregistrează diferența pentru factura repartizată.
    </p>}
  </>
}

export function StoreNotice({ error, loading, retry }: { error: string, loading: boolean, retry: () => void }) {
  if (loading) return <small role="status">Se încarcă depozitele…</small>
  if (!error) return null
  return <div role="alert"><p className="error">{error} Poți folosi depozitul implicit.</p>
    <button type="button" className="text-button" onClick={retry}>Reîncearcă</button></div>
}
