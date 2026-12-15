import { useEffect, useState } from 'react'
import { newId } from '../../shared/id'
import { answerReservation, getBooking, getOptions, sendRequest, type Booking, type Option, type Request } from './api'
import { useTokens } from './tokens'

export function useBooking(slug: string) {
  const { tokens, remember, dismiss } = useTokens(slug)
  const [unverified, setUnverified] = useState<string>()
  const [options, setOptions] = useState<Option[]>()
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const [view, setView] = useState<'list' | 'form'>()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    getOptions(slug, signal).then(result => {
      if (signal.aborted) return
      setOptions(result)
      setFailed(false)
    }).catch(() => {
      if (!signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [slug, revision])

  const refresh = () => setRevision(value => value + 1)

  function show(next?: 'list' | 'form') {
    if (sending) return
    setUnverified(undefined)
    setError('')
    setView(next)
  }

  async function submit(request: Request) {
    if (sending || view !== 'form') return
    setSending(true)
    setError('')
    // Retain the same key across an interrupted submission or an explicit retry.
    const token = unverified ?? newId()
    remember(token)
    try {
      const result = await sendRequest(slug, token, request)
      if (result === 'unknown') {
        const status = await getBooking(token, new AbortController().signal)
        if (!status) throw new Error()
      } else if (result !== 'sent') {
        dismiss(token)
        setUnverified(undefined)
        if (result === 'stale') refresh()
        setError(result === 'stale' ? 'Disponibilitatea s-a schimbat. Apasă „Schimbă locul” și verifică din nou.'
          : 'Verifică intervalul, numărul de persoane și datele de contact.')
        return
      }
      setUnverified(undefined)
      setView('list')
    } catch {
      setUnverified(token)
      setError('Nu am primit confirmarea trimiterii. Reîncearcă pentru aceeași cerere.')
    } finally {
      setSending(false)
    }
  }

  const active = view === 'list' && !tokens.length ? undefined : view
  return {
    view: active, show, options, failed, refresh, submit, sending, error, tokens, dismiss,
    uncertain: !!unverified, clearError: () => setError(''),
  }
}

export function useTracking(key: string) {
  const [booking, setBooking] = useState<Booking | null>()
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const [answering, setAnswering] = useState(false)
  const [answerError, setAnswerError] = useState('')

  useEffect(() => {
    if (answering) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: number
    async function read() {
      try {
        const result = await getBooking(key, signal)
        if (signal.aborted) return
        setBooking(result)
        setFailed(false)
        if (!result?.alternative) setAnswerError('')
        if (!result || ['cancelled', 'no_show', 'completed'].includes(result.status)) return
      } catch {
        if (signal.aborted) return
        setFailed(true)
      }
      timer = window.setTimeout(read, 15000)
    }
    void read()
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [key, revision, answering])

  async function answer(accept: boolean) {
    if (!booking?.alternative || answering) return
    setAnswering(true)
    setAnswerError('')
    try {
      await answerReservation(key, booking.revision, accept)
      setBooking(undefined)
    } catch (reason) {
      setAnswerError(reason instanceof Error ? reason.message : 'Verifică starea cererii.')
    } finally { setAnswering(false) }
  }

  return { booking, failed, refresh: () => setRevision(value => value + 1), answer, answering, answerError }
}
