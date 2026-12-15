import { useEffect, useReducer, useState } from 'react'
import { AccessRevoked, loadBoard, type Board } from './api'

export function useBoard(slug: string, onAccessLost: () => void) {
  const [board, setBoard] = useState<Board>()
  const [error, setError] = useState('')
  const [revision, refresh] = useReducer(value => value + 1, 0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let timer: number
    async function read() {
      try {
        const data = await loadBoard(slug, signal)
        if (signal.aborted) return
        setBoard(data)
        setError('')
      } catch (reason) {
        if (signal.aborted) return
        if (reason instanceof AccessRevoked) {
          setBoard(undefined)
          onAccessLost()
          return
        }
        setError('Conexiune întreruptă. Reîncercăm automat.')
      }
      timer = window.setTimeout(read, 4000)
    }
    void read()
    window.addEventListener('focus', refresh)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [slug, revision, onAccessLost])
  return { board, error, refresh }
}
