import { useState } from 'react'

export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run<T>(operation: () => Promise<T>, done: (value: T) => void) {
    if (busy) return
    setError('')
    setBusy(true)
    let value: T
    try {
      value = await operation()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Cererea nu a fost confirmată.')
      return
    } finally {
      setBusy(false)
    }
    done(value)
  }

  return { busy, error, run, clear: () => setError('') }
}
