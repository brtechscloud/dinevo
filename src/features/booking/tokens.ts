import { useEffect, useState } from 'react'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function read(storage: string, fallback: string[]) {
  try {
    const raw = localStorage.getItem(storage)
    if (!raw) return []
    // Older menus stored a single UUID without JSON encoding.
    if (uuid.test(raw)) return [raw]
    const tokens: unknown = JSON.parse(raw)
    if (!Array.isArray(tokens)) return []
    return Array.from(new Set(tokens.filter((key): key is string => typeof key === 'string' && uuid.test(key))))
  } catch { return fallback }
}

export function useTokens(slug: string) {
  const storage = 'dinevo-booking:' + slug
  const [tokens, setTokens] = useState(() => read(storage, []))
  const [inMemory, setInMemory] = useState(false)

  useEffect(() => {
    if (inMemory) return
    function sync(event: StorageEvent) {
      if (event.key === storage || !event.key) setTokens(read(storage, []))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [storage, inMemory])

  function update(token: string, include: boolean) {
    const current = inMemory ? tokens : read(storage, tokens)
    const others = current.filter(key => key !== token)
    const next = include ? [token, ...others] : others
    setTokens(next)
    try {
      if (next.length) localStorage.setItem(storage, next.length === 1 ? next[0] : JSON.stringify(next))
      else localStorage.removeItem(storage)
    } catch { setInMemory(true) }
  }
  return { tokens, remember: (key: string) => update(key, true), dismiss: (key: string) => update(key, false) }
}
