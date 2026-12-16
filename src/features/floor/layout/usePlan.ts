import { useEffect, useState } from 'react'
import type { WorkspaceProps } from '../../../shared/workspace'
import { can } from '../../../shared/permissions'
import { isSnapshot, readLayout, saveLayout } from './api'
import { initialPlan, problem } from './model'
import type { Plan, Snapshot } from './types'

type History = { past: Plan[], current: Snapshot, future: Plan[] }

function restore(key: string) {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (isSnapshot(saved) && saved.plan.levels.length && saved.plan.spaces.length) return saved
  } catch { /* Storage is optional. */ }
}

function remember(key: string, value?: Snapshot) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value))
    else sessionStorage.removeItem(key)
  } catch { /* The in-memory draft still works in private mode. */ }
}

export function usePlan({ slug, board, refresh }: WorkspaceProps) {
  const key = 'dinevo-layout:' + board.menu_id
  const admin = can(board, 'layout')
  const [saved, setSaved] = useState<Snapshot>()
  const [history, setHistory] = useState<History>()
  const [parked, setParked] = useState(() => admin ? restore(key) : undefined)
  const [loadingError, setLoadingError] = useState('')
  const [error, setError] = useState('')
  const [reload, retry] = useState(0)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const draft = history?.current
  const dirty = draft && draft.plan !== saved?.plan

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    readLayout(slug, signal).then(value => {
      if (signal.aborted) return
      setSaved(previous => previous && previous.revision > value.revision ? previous : value)
      setLoadingError('')
    }).catch(() => {
      if (!signal.aborted) setLoadingError('Planul locației nu s-a putut actualiza.')
    })
    return () => controller.abort()
  }, [slug, board.layout_revision, reload])

  useEffect(() => {
    if (draft && dirty) remember(key, draft)
    else if (draft) remember(key)
  }, [dirty, draft, key])

  function edit(resume = false) {
    if (!saved || !admin) return
    const plan = saved.plan.levels.length ? saved.plan : initialPlan(board.points)
    const current = resume && parked ? parked : { revision: saved.revision, plan }
    setHistory({ past: [], current, future: [] })
    setNotice('')
    setError('')
  }

  function discard() {
    remember(key)
    setParked(undefined)
    setHistory(undefined)
    setError('')
  }

  function change(plan: Plan) {
    if (!history || saving || plan === history.current.plan) return
    setHistory({
      current: { revision: history.current.revision, plan },
      past: [...history.past.slice(-39), history.current.plan], future: [],
    })
    setError('')
  }

  function travel(back: boolean) {
    if (!history || saving) return
    const { past, current, future } = history
    const plan = back ? past.at(-1) : future[0]
    if (!plan) return
    setHistory({
      current: { ...current, plan },
      past: back ? past.slice(0, -1) : [...past, current.plan],
      future: back ? [current.plan, ...future] : future.slice(1),
    })
    setError('')
  }

  async function save() {
    if (!admin || !draft || saving) return
    const reason = problem(draft.plan, board.points)
    if (reason) return setError(reason)
    setSaving(true)
    setError('')
    try {
      const revision = await saveLayout(slug, draft.revision, draft.plan)
      setSaved({ plan: draft.plan, revision })
      discard()
      setNotice('Plan salvat. Echipa vede noua configurație.')
      refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Planul nu a fost salvat.')
      retry(r => r + 1)
    } finally {
      setSaving(false)
    }
  }

  return {
    saved, draft, dirty, parked, error, loadingError, saving, notice, edit, discard, change, save,
    canUndo: !!history?.past.length, canRedo: !!history?.future.length, travel,
    retry: () => retry(r => r + 1),
  }
}

export type PlanState = ReturnType<typeof usePlan>
