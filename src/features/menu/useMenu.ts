import { useEffect, useReducer, useState } from 'react'
import { PRODUCT_NAME } from '../../shared/product'
import { fetchAvailability, fetchMenu } from './api'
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
    if (editing || refreshing || !result.menu) return
    let active: AbortController | undefined
    async function sync() {
      if (document.visibilityState !== 'visible') return
      active?.abort()
      const request = active = new AbortController()
      try {
        const status = await fetchAvailability(slug, request.signal)
        if (request.signal.aborted) return
        setResult(previous => {
          const menu = previous.menu
          if (!menu || menu.slug !== slug) return previous
          let changed = false
          const products = menu.products.map(product => {
            const available = status.get(product.id) === true
            if (product.available === available) return product
            changed = true
            return { ...product, available }
          })
          return changed ? { ...previous, menu: { ...menu, products } } : previous
        })
      } catch { /* Keep the last status. The server validates each order again. */ }
    }
    const timer = window.setInterval(sync, 15_000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      active?.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [slug, editing, refreshing, result.menu?.id])

  useEffect(() => {
    function restore(event: PageTransitionEvent) { if (event.persisted) refresh() }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  return { menu: result.menu, error: refreshing ? '' : result.error, refreshing, refresh }
}
