import { useEffect, useRef, useState } from 'react'
import type { IngredientIndex } from '../model'
import * as api from './api'
import type { Connection, Message } from './types'

function authorizationNotice() {
  const result = new URLSearchParams(location.hash.split('?')[1]).get('spv')
  if (result === 'cancelled') return 'Autorizarea la ANAF a fost anulată.'
  if (result === 'error') return 'ANAF nu a confirmat autorizarea. Reia conectarea.'
  return ''
}

type Selection = Awaited<ReturnType<typeof api.review>>
export function useInbox(slug: string, ingredients: IngredientIndex, clear: () => void, enabled = true) {
  const [connection, setConnection] = useState<Connection>()
  const [messages, setMessages] = useState<Message[]>()
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(authorizationNotice)
  const [selection, select] = useState<Selection | 'upload'>()
  const current = useRef<AbortController | null>(null)

  async function run(task: (signal: AbortSignal) => Promise<void>) {
    current.current?.abort()
    const request = new AbortController()
    current.current = request
    setBusy(true)
    setError('')
    try {
      await task(request.signal)
    } catch (reason) {
      if (request.signal.aborted) return
      if (reason instanceof api.SessionChanged) {
        setConnection(undefined)
        setMessages(undefined)
      }
      setError(reason instanceof Error ? reason.message : 'Operațiunea SPV a eșuat.')
    } finally {
      if (!request.signal.aborted) setBusy(false)
    }
  }

  function reload(disconnect = false) {
    void run(async signal => {
      const info = await api.status(slug, signal, disconnect)
      if (signal.aborted) return
      setConnection(info)
      setMessages(undefined)
      if (disconnect) setNotice('Conexiunea SPV a firmei a fost închisă.')
    })
  }

  useEffect(() => {
    if (!enabled) return
    if (location.hash.includes('&spv=')) history.replaceState(null, '', '#stoc?tab=facturi')
    reload()
    return () => current.current?.abort()
  }, [slug, enabled])

  function refresh(days: number) {
    if (!connection?.cif) return
    clear()
    setMessages(undefined)
    setNotice('')
    void run(async signal => {
      const items = await api.inbox(slug, connection, days, signal)
      if (!signal.aborted) setMessages(items)
    })
  }

  function review(message: Message) {
    if (!connection?.cif) return
    clear()
    void run(async signal => {
      const invoice = await api.review(slug, connection, message, ingredients, signal)
      if (!signal.aborted) select(invoice)
    })
  }

  function close(saved: boolean) {
    select(undefined)
    if (saved && connection && messages && selection !== 'upload') {
      void run(async signal => {
        setMessages(undefined)
        const items = await api.received(slug, connection, messages, signal)
        if (!signal.aborted) setMessages(items)
      })
    }
  }

  return {
    selection, close,
    props: {
      connection, messages, busy, error, notice,
      onRetry: () => reload(), onDisconnect: () => { if (connection?.cif) reload(true) },
      onRefresh: refresh, onReview: review,
      onUpload: () => { clear(); select('upload') },
      onConnect: (cif: string) => {
        if (!connection?.configured || !connection.assignedCif || connection.assignedCif !== cif) return
        setNotice('')
        void run(signal => api.connect(slug, cif, signal))
      },
    },
  }
}
