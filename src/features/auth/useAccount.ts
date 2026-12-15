import { useCallback, useEffect, useState } from 'react'
import { createMenu, getMenuSlug, observeSession, signOut, type AccountSession } from './api'

export function useSession() {
  const [session, setSession] = useState<AccountSession | null>()
  useEffect(() => observeSession(setSession), [])
  return session
}

export function useOwnerMenu(initialName: string) {
  const [slug, setSlug] = useState<string | null>()
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        let current = await getMenuSlug(signal)
        // The venue name survives email confirmation. Ownership is determined by the RPC.
        if (!current && initialName && !signal.aborted) {
          current = await createMenu(initialName, signal).catch(() => null)
        }
        if (!signal.aborted) setSlug(current)
      } catch {
        if (!signal.aborted) setError('Nu am putut deschide meniul contului.')
      }
    }
    void load()
    return () => controller.abort()
  }, [initialName])

  const logout = useCallback(async () => {
    try {
      await signOut()
      window.location.replace('/')
    } catch {
      setError('Deconectarea a eșuat. Încearcă din nou.')
    }
  }, [])

  return { slug, error, logout, setSlug }
}
