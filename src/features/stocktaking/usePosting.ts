import { useEffect, useState } from 'react'
import { lotWorkspace, type LotBalance, type LotWorkspace } from '../../shared/api/lots'
import { PostingError, submitPosting, type Posting } from './api'

type Change = { before?: LotBalance, after?: LotBalance }
type Phase = 'edit' | 'review' | 'posting' | 'conflict' | 'changed' | 'unknown' | 'denied'

function changesBetween(before: LotWorkspace, after: LotWorkspace): Change[] {
  const key = (item: LotBalance) => item.store_id + ':' + item.lot_id
  const old = new Map(before.balances.map(item => [key(item), item]))
  const changes: Change[] = []
  for (const item of after.balances) {
    const previous = old.get(key(item))
    if (!previous || previous.revision !== item.revision || previous.quantity !== item.quantity) {
      changes.push({ before: previous, after: item })
    }
    old.delete(key(item))
  }
  for (const item of old.values()) changes.push({ before: item })
  return changes
}

export function usePosting(slug: string, saved: () => void) {
  const [workspace, setWorkspace] = useState<LotWorkspace>()
  const [phase, setPhase] = useState<Phase>('edit')
  const [entry, setEntry] = useState<Posting>()
  const [changes, setChanges] = useState<Change[]>([])
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)

  useEffect(() => {
    const request = new AbortController()
    lotWorkspace(slug, request.signal).then(result => {
      if (!request.signal.aborted) { setWorkspace(result); setError('') }
    }).catch(() => {
      if (!request.signal.aborted) setError('Nu am putut citi loturile locației.')
    })
    return () => request.abort()
  }, [slug])

  async function reread() {
    if (reading) return
    setReading(true)
    setError('')
    try {
      const result = await lotWorkspace(slug, AbortSignal.timeout(15000))
      setChanges(workspace ? changesBetween(workspace, result) : [])
      setWorkspace(result)
      setEntry(undefined)
      setPhase(workspace ? 'changed' : 'edit')
    } catch {
      setError('Recitirea stocului a eșuat. Încearcă din nou.')
    } finally {
      setReading(false)
    }
  }

  function review(next: Posting) {
    setError('')
    setEntry(next)
    setPhase('review')
  }

  function back() {
    if (phase !== 'review') return
    setEntry(undefined)
    setError('')
    setPhase('edit')
  }

  async function confirm() {
    if (!entry || (phase !== 'review' && phase !== 'unknown')) return
    setPhase('posting')
    setError('')
    try {
      await submitPosting(slug, entry)
      saved()
    } catch (reason) {
      const failure = reason instanceof PostingError ? reason : new PostingError('unknown', 'Confirmarea lipsește. Reîncearcă aceeași cerere.')
      setError(failure.message)
      if (failure.kind === 'conflict') setPhase('conflict')
      else if (failure.kind === 'denied') setPhase('denied')
      else if (failure.kind === 'invalid') setPhase('conflict')
      else setPhase('unknown')
    }
  }

  function acceptChanges() {
    setChanges([])
    setError('')
    setPhase('edit')
  }

  return { workspace, phase, entry, changes, error, reading, reread, review, back, confirm, acceptChanges }
}

export type PostingState = ReturnType<typeof usePosting>
