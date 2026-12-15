import { useEffect, useState } from 'react'
import { fetchPoint, fetchStatus, requestService, type RequestStatus } from './api'

function storedRequest(key: string) {
  try { return sessionStorage.getItem(key) } catch { return null }
}

function remember(key: string, id: string | null) {
  try {
    if (id) sessionStorage.setItem(key, id)
    else sessionStorage.removeItem(key)
  } catch {
    // Browsers that disable storage can still follow the request in memory.
  }
}

export function useService(slug: string, pointId: string) {
  const key = `qr-service:${slug}:${pointId}`
  const [label, setLabel] = useState<string | null>()
  const [attempt, setAttempt] = useState(0)
  const [requestId, setRequestId] = useState(() => storedRequest(key))
  const [status, setStatus] = useState<RequestStatus>()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetchPoint(slug, pointId, signal).then(name => {
      if (signal.aborted) return
      if (!name) remember(key, null)
      setLabel(name)
    }).catch(() => {
      if (!signal.aborted) setError('Locul nu a putut fi verificat.')
    })
    return () => controller.abort()
  }, [slug, pointId, key, attempt])

  useEffect(() => {
    if (!label || !requestId) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: number
    async function poll(id: string) {
      try {
        const next = await fetchStatus(pointId, id, signal)
        if (signal.aborted) return
        setStatus(next ?? undefined)
        setError(next ? '' : 'Cererea nu mai este disponibilă.')
        if (!next || next === 'done') {
          remember(key, null)
          setRequestId(null)
          return
        }
      } catch {
        if (signal.aborted) return
        setError('Nu am putut actualiza starea cererii. Reîncercăm…')
      }
      timer = window.setTimeout(() => poll(id), 4000)
    }
    void poll(requestId)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [pointId, key, label, requestId])

  function retry() {
    setError('')
    setAttempt(value => value + 1)
  }

  async function send() {
    if (!label || sending || requestId) return
    setSending(true)
    setError('')
    setStatus(undefined)
    try {
      const id = await requestService(slug, pointId)
      remember(key, id)
      if (id) setRequestId(id)
      else setLabel(null)
    } catch {
      setError('Nu am putut confirma trimiterea cererii.')
    } finally {
      setSending(false)
    }
  }

  return { label, status, sending, active: !!requestId, error, retry, send }
}
