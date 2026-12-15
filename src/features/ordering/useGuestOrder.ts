import { useCallback, useEffect, useState } from 'react'
import { addItem, changeQuantity, ExpiredVisit, getOrder, joinVisit, placeOrder, type Order, type Selection } from './api'
import { newId, readVisit, remember, submissionFor, type Visit } from './session'

export type Panel = 'products' | 'cart' | 'bill'

export function useGuestOrder(storageKey: string, slug: string, pointId: string, productId?: string) {
  const [visit, setVisit] = useState(() => readVisit(storageKey))
  const [order, setOrder] = useState<Order>()
  const [panel, setPanel] = useState<Panel>()
  const [busy, setBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const [unavailable, setUnavailable] = useState(false)
  const [revision, retry] = useState(0)
  const key = visit?.key
  const submittedId = visit?.submission?.id

  useEffect(() => {
    if (productId) {
      setPanel('products')
      setError('')
    }
  }, [productId])

  const saveVisit = useCallback((next: Visit | null) => {
    remember(storageKey, next)
    setVisit(next)
  }, [storageKey])

  const expire = useCallback(() => {
    saveVisit(null)
    setOrder(undefined)
    setSyncing(false)
    setUnavailable(false)
    setError('Sesiunea s-a încheiat. Cere personalului un PIN nou.')
  }, [saveVisit])

  useEffect(() => {
    if (!key || busy) return
    const controller = new AbortController()
    let timer: number
    async function read(guestKey: string) {
      try {
        const next = await getOrder(guestKey, controller.signal)
        if (controller.signal.aborted) return
        // An interrupted response may have reached the server. Confirm by request
        // ID on a read, without placing the order again or guessing from an empty cart.
        if (submittedId && next.submissions.some(item => item.request_id === submittedId)) {
          saveVisit({ key: guestKey })
          setError('')
          if (panel === 'cart') setPanel('bill')
        }
        setOrder(next)
        setSyncing(false)
        setUnavailable(false)
        const pending = next.submissions.some(item => item.status === 'pending')
        timer = window.setTimeout(() => read(guestKey), panel || pending ? 4000 : 25000)
      } catch (reason) {
        if (controller.signal.aborted) return
        if (reason instanceof ExpiredVisit) return expire()
        setSyncing(false)
        setUnavailable(true)
        timer = window.setTimeout(() => read(guestKey), panel ? 6000 : 25000)
      }
    }
    void read(key)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [key, busy, panel, revision, expire, saveVisit, submittedId])

  function show(next?: Panel) {
    if (busy) return
    setPanel(next)
    setError('')
  }

  async function run(task: () => Promise<void>, next?: Panel) {
    if (busy || syncing) return
    setBusy(true)
    setError('')
    try {
      await task()
      if (next) setOrder(undefined)
      else setSyncing(true)
      setUnavailable(false)
      if (next) setPanel(next)
    } catch (reason) {
      if (reason instanceof ExpiredVisit) expire()
      else {
        setSyncing(!!key)
        setError(reason instanceof Error ? reason.message : 'Operația nu a fost confirmată.')
      }
    } finally {
      setBusy(false)
    }
  }

  function join(pin: string) {
    void run(async () => {
      const guestKey = newId()
      await joinVisit(slug, pointId, pin, guestKey)
      saveVisit({ key: guestKey })
    }, 'products')
  }

  function add(selection: Selection) {
    if (key) void run(() => addItem(key, selection), 'cart')
  }

  function change(itemId: string, quantity: number) {
    if (key) void run(() => changeQuantity(key, itemId, quantity))
  }

  function submit(shared: boolean) {
    if (!visit || !order) return
    void run(async () => {
      // Reuse the same request ID only for a deliberate retry of the same selection.
      const expected = order.cart.filter(item => shared || item.mine).map(({ id, quantity }) => ({ id, quantity }))
      const submission = submissionFor(visit, expected, shared)
      saveVisit({ ...visit, submission })
      await placeOrder(visit.key, shared, submission.id, expected)
      saveVisit({ key: visit.key })
    }, 'bill')
  }

  return {
    joined: !!key, order, panel, busy, syncing, error, unavailable,
    show, join, add, change, submit, refresh: () => retry(value => value + 1),
  }
}
