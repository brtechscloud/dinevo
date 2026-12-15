import { useCallback, useEffect, useReducer, useState } from 'react'
import { db } from '../../shared/api/supabase'
import { AccessRevoked, loadBoard, type Board } from './api'

function useEvents(menuId: string | undefined, refresh: () => void) {
  const [live, setLive] = useState(false)
  useEffect(() => {
    if (!menuId) return
    let disposed = false
    const channel = db.channel('venue:' + menuId)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'venue_pulses', filter: 'menu_id=eq.' + menuId,
      }, refresh)
      .subscribe(status => {
        if (disposed) return
        setLive(status === 'SUBSCRIBED')
        if (status === 'SUBSCRIBED') refresh()
      })
    return () => {
      disposed = true
      void db.removeChannel(channel)
    }
  }, [menuId, refresh])
  return live
}

export function useBoard(slug: string, onAccessLost: () => void) {
  const [board, setBoard] = useState<Board>()
  const [error, setError] = useState('')
  const [revision, refresh] = useReducer(value => value + 1, 0)
  const refreshVisible = useCallback(() => {
    if (document.visibilityState === 'visible') refresh()
  }, [])
  const live = useEvents(board?.menu_id, refreshVisible)

  useEffect(() => {
    const timer = window.setInterval(refreshVisible, live ? 30_000 : 6_000)
    document.addEventListener('visibilitychange', refreshVisible)
    window.addEventListener('online', refreshVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshVisible)
      window.removeEventListener('online', refreshVisible)
    }
  }, [live, refreshVisible])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    loadBoard(slug, signal).then(data => {
      if (signal.aborted) return
      setBoard(data)
      setError('')
    }).catch(reason => {
      if (signal.aborted) return
      if (reason instanceof AccessRevoked) {
        setBoard(undefined)
        onAccessLost()
      } else {
        setError('Datele localului nu s-au actualizat. Reîncercăm automat.')
      }
    })
    return () => controller.abort()
  }, [slug, revision, onAccessLost])
  return { board, error, refresh, revision, live }
}
