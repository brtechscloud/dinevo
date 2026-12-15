import { useEffect, useReducer, useState } from 'react'
import { PRODUCT_NAME } from '../../shared/product'
import { fetchMenu } from './api'
import type { Menu } from './model'

type Result = { menu?: Menu, request: number, error: string }

export function useMenu(slug: string, editing: boolean) {
  const [result, setResult] = useState<Result>({ request: -1, error: '' })
  const [request, refresh] = useReducer(value => value + 1, 0)
  const refreshing = result.request !== request

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
    fetchMenu(slug, signal).then(menu => {
      if (controller.signal.aborted) return
      setResult({ menu, request, error: '' })
      document.title = [menu.name, editing ? 'Administrare' : 'Meniu', PRODUCT_NAME].join(' · ')
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return
      setResult(previous => ({
        ...previous, request,
        error: signal.aborted ? 'Citirea meniului a durat prea mult.' :
          reason instanceof Error ? reason.message : 'Meniul nu a putut fi încărcat.',
      }))
    })
    return () => controller.abort()
  }, [slug, editing, request])

  useEffect(() => {
    function restore(event: PageTransitionEvent) { if (event.persisted) refresh() }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  return { menu: result.menu, error: refreshing ? '' : result.error, refreshing, refresh }
}
