import { AsyncLocalStorage } from 'node:async_hooks'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../src/shared/api/database.types'

type Client = SupabaseClient<Database>
export const clients = new AsyncLocalStorage<Client>()

export function newClient(url: string, key: string) {
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    db: { retry: false },
    global: { fetch: (url, init) => fetch(url, {
      ...init, redirect: 'error',
      signal: AbortSignal.any([AbortSignal.timeout(20000), ...(init?.signal ? [init.signal] : [])]),
    }) },
  })
}

// Existing feature modules call db.rpc(), db.from() and db.auth. Never fall back
// to another connection when asynchronous work runs outside its own session.
export const db = new Proxy({} as Client, {
  get(_, property) {
    const client = clients.getStore()
    if (!client) throw new Error('Lipsește sesiunea dinevo.')
    const value = Reflect.get(client, property)
    return typeof value === 'function' ? value.bind(client) : value
  },
})
