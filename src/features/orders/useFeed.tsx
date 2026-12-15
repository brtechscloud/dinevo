import { useEffect, useState } from 'react'

// New revisions come from the workspace. A previous venue's data never appears on a new one.
export function useFeed<T>(read: (key: string, signal: AbortSignal) => Promise<T>, key: string, revision: number):
  { data?: T, error?: string } {
  const [snapshot, setSnapshot] = useState<{ key: string, data?: T, error?: string }>()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    read(key, signal).then(data => {
      if (!signal.aborted) setSnapshot({ key, data })
    }).catch((reason: unknown) => {
      if (!signal.aborted) setSnapshot({ key, error: reason instanceof Error ? reason.message : 'Citire eșuată.' })
    })
    return () => controller.abort()
  }, [read, key, revision])
  return snapshot?.key === key ? snapshot : {}
}

export function FeedStatus({ error, refresh }: { error?: string, refresh: () => void }) {
  return error
    ? <div className="dv-tools"><p className="error" role="alert">{error}</p>
        <button className="dv-secondary" onClick={refresh}>Reîncarcă</button></div>
    : <p role="status">Se încarcă…</p>
}

export function useSave(refresh: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(write: () => Promise<void>, done: () => void) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await write()
      done()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Salvarea nu a fost confirmată.')
    } finally {
      setBusy(false)
      refresh()
    }
  }
  return { busy, error, save, clearError: () => setError('') }
}
