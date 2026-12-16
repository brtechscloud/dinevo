import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { WorkspaceProps } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import type { Snapshot } from '../floor/layout/types'
import { Agenda, DayPicker } from './Agenda'
import { Decision, ReservationEditor } from './Editor'
import { RequestReview } from './RequestReview'
import { schedule } from './api'
import { isOnDay, labels, placesFor, today, type Panel } from './model'
import './reservations.css'

function useAgenda(slug: string, day: string, revision: number, layoutRevision: number) {
  const layout = useRef<Snapshot | undefined>(undefined)
  const [data, setData] = useState<Awaited<ReturnType<typeof schedule>>>()
  const [error, setError] = useState('')
  useEffect(() => {
    const request = new AbortController()
    const known = layout.current?.revision === layoutRevision ? layout.current : undefined
    schedule(slug, day, request.signal, known).then(result => {
      if (request.signal.aborted) return
      layout.current = result.layout
      setError('')
      setData(result)
    }).catch(e => {
      if (!request.signal.aborted) setError(e.message)
    })
    return () => request.abort()
  }, [slug, day, revision, layoutRevision])
  return { data: data?.day === day ? data : undefined, error }
}

function selectPoint(id: string) {
  location.hash = id ? '#rezervari?punct=' + encodeURIComponent(id) : '#rezervari'
}

function Calendar({ slug, board, refresh, revision }: WorkspaceProps) {
  const params = new URLSearchParams(location.hash.split('?')[1])
  const [day, selectDay] = useState(() => {
    const date = params.get('zi')
    return date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) ? date : today()
  })
  const [status, filter] = useState('')
  const [queue, showQueue] = useState(false)
  const [panel, edit] = useState<Panel>()
  const [message, notify] = useState('')
  const { data, error } = useAgenda(slug, day, revision, board.layout_revision)
  const working = can(board, 'reservations') && (board.staff_role === 'owner' || board.staff.some(person => person.mine && person.shift_since))
  const pointId = params.get('punct')
  const places = data ? placesFor(board.points, data.layout.plan) : []
  const selected = places.find(point => point.id === pointId)
  const requests = data?.rows.filter(row => row.status === 'pending') ?? []
  const rows = data?.rows.filter(row => isOnDay(row, day)
    && (!selected || selected.id === row.point_id
      || (row.status === 'pending' && (row.preferred_id === selected.id || row.proposed_id === selected.id)))
    && (!status || row.status === status)) ?? []
  function saved(text: string, bookingDay?: string) {
    notify(text)
    edit(undefined)
    if (bookingDay) {
      showQueue(false)
      selectDay(bookingDay)
      filter('')
      if (pointId) selectPoint('')
    }
  }
  const dialog = { close: () => edit(undefined), refresh, saved }

  return <div className="dv-section res-calendar">
    <div className="dv-tools res-toolbar">
      <button className={queue ? 'dv-secondary' : 'primary'} aria-pressed={!queue}
        onClick={() => { showQueue(false); notify('') }}>Agenda zilei</button>
      <button className={queue ? 'primary' : 'dv-secondary'} aria-pressed={queue}
        onClick={() => { showQueue(true); notify('') }}>
        De confirmat <span className="res-count">{data ? requests.length : board.pending_reservations}</span>
      </button>
      {working && !!places.length &&
        <button className="primary res-add" onClick={() => edit({ mode: 'edit' })}><Plus />Rezervare nouă</button>}
    </div>
    {!working && <p><a href="#echipa">Începe tura</a> pentru a gestiona rezervările.</p>}
    {data && !places.length && <p>Adaugă un punct în <a href="#sala">planul locației</a> ca să poți atribui rezervări.</p>}
    {error && <div className="dv-tools" role="alert">
      <span className="error">{error}</span><button className="text-button" onClick={refresh}>Reîncarcă agenda</button>
    </div>}
    {message && <p className="res-message" role="status">{message}</p>}
    <section className="dv-surface dv-section">
      {queue ? <h2>Cereri pentru toate datele</h2> :
        <div className="dv-tools res-filters">
          <DayPicker day={day} change={value => { selectDay(value); notify('') }} />
          <select aria-label="Punct de servire" value={selected?.id ?? ''} onChange={e => selectPoint(e.target.value)}>
            <option value="">Toate punctele</option>
            {places.map(p => <option key={p.id} value={p.id}>{p.label} · {p.area}</option>)}
          </select>
          <select aria-label="Stare rezervare" value={status} onChange={e => filter(e.target.value)}>
            <option value="">Toate stările</option>
            {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>}
      {!data && !error && <p role="status">Se încarcă rezervările…</p>}
      {data && <Agenda rows={queue ? requests : rows} places={places} working={working} queue={queue}
        edit={value => { notify(''); edit(value) }} />}
      <small className="res-meta">Orele sunt afișate în fusul orar al României.</small>
    </section>
    {working && panel && (panel.mode === 'edit' ?
      <ReservationEditor {...dialog} {...{ slug, places, revision }} day={queue ? today() : day}
        selected={queue ? undefined : selected} row={panel.row} /> :
      panel.mode === 'respond' ? <RequestReview {...dialog} {...{ slug, places, revision }} row={panel.row} /> :
      <Decision {...dialog} row={panel.row} mode={panel.mode} />)}
  </div>
}

export function Reservations(props: WorkspaceProps) {
  return <Calendar key={props.slug} {...props} />
}
