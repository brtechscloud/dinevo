import { useEffect, useReducer, useState } from 'react'
import { fetchMenu } from './api'
import type { Menu } from './model'

export function useMenu(slug: string, editing: boolean) {
  const [menu, setMenu] = useState<Menu>()
  const [error, setError] = useState('')
  const [revision, refresh] = useReducer(value => value + 1, 0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetchMenu(slug, signal).then(result => {
      if (signal.aborted) return
      setMenu(result)
      setError('')
      document.title = result.name + (editing ? ' · Administrare' : ' · Meniu')
    }).catch(e => { if (!signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [slug, editing, revision])

  useEffect(() => {
    function restore(event: PageTransitionEvent) { if (event.persisted) refresh() }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  return { menu, error, refresh }
}
