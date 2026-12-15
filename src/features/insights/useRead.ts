import { useEffect, useReducer, useState } from 'react'

type Reader<T> = (signal: AbortSignal) => Promise<T>

// Keep the previous rows on background refresh, never across queries or venues.
export function useRead<T>(read: Reader<T>, revision: number) {
  const [result, setResult] = useState<{ read: Reader<T>, data?: T, error?: string }>()
  const [attempt, retry] = useReducer(value => value + 1, 0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    read(signal).then(data => {
      if (!signal.aborted) setResult({ read, data })
    }).catch(reason => {
      if (signal.aborted) return
      const error = reason instanceof Error ? reason.message : 'Conexiunea a fost întreruptă.'
      setResult(previous => ({ read, data: previous?.read === read ? previous.data : undefined, error }))
    })
    return () => controller.abort()
  }, [read, revision, attempt])
  const current = result?.read === read ? result : undefined
  return { data: current?.data, error: current?.error, retry }
}
