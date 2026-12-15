import { useEffect, useState } from 'react'
import { defaultEnd, localNow } from '../booking/time'
import { ActionDialog, type DialogProps } from '../floor/ActionDialog'
import { capacity, kinds, people } from '../floor/model'
import '../floor/floor.css'
import { act, save, taken } from './api'
import { initialTimes, interval, type Action, type Place, type Reservation } from './model'

type Props = DialogProps & {
  slug: string
  day: string
  places: Place[]
  selected?: Place
  revision: number
  row?: Reservation
  saved: (message: string, day?: string) => void
}

export function useConflicts(slug: string, start: string, end: string, skip: string | undefined, revision: number):
  { busy?: Set<string>, error?: string } {
  const [check, setCheck] = useState<{ start: string, end: string, busy?: Set<string>, error?: string }>()
  const invalid = !start || !end || end <= start ? 'Alege un interval cu sfârșitul după început.' :
    end <= localNow() ? 'Intervalul s-a încheiat. Alege o oră viitoare pentru sfârșit.' : ''
  useEffect(() => {
    if (invalid) return
    const request = new AbortController()
    const timer = window.setTimeout(() => {
      taken(slug, start, end, skip, request.signal).then(busy => {
        if (!request.signal.aborted) setCheck({ start, end, busy })
      }).catch(e => {
        if (!request.signal.aborted) setCheck({ start, end, error: e.message })
      })
    }, 160)
    return () => { window.clearTimeout(timer); request.abort() }
  }, [slug, start, end, skip, revision, invalid])
  if (invalid) return { error: invalid }
  if (check?.start === start && check.end === end) return check
  return {}
}

function choices(places: Place[], kind: Place['kind'], guests: number, busy?: Set<string>, request?: Reservation) {
  return places.filter(p => p.kind === kind && (!request || p.spaceId === request.space_id))
    .map(p => ({
      point: p,
      reason: p.seats < guests ? 'Capacitate depășită' : busy?.has(p.id) ? 'Rezervat' : '',
    })).sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || a.point.seats - b.point.seats)
}

export function ReservationEditor({ slug, day, places, selected, revision, row, saved, ...dialog }: Props) {
  const request = row?.status === 'pending' ? row : undefined
  const fixed = row?.status === 'confirmed' && row.preferred_id ? row : undefined
  const initial = selected ?? places.find(p => p.kind === 'table') ?? places[0]
  const [kind, setKind] = useState(row?.kind ?? initial?.kind ?? 'table')
  const [point, setPoint] = useState(row ? row.point_id ?? '' : selected?.id ?? '')
  const [guests, setGuests] = useState(String(row?.guests_count ?? Math.min(initial?.seats ?? 2, 2)))
  const [{ start, end }, setTimes] = useState(() => initialTimes(day, kind, row))
  const { busy, error } = useConflicts(slug, start, end, row?.id, revision)
  const needsSpace = request && !places.some(p =>
    p.kind === kind && p.spaceId === request.space_id && p.seats >= Number(guests))
  const candidates = fixed ? places.filter(p => p.id === fixed.point_id) : places
  const options = choices(candidates, kind, Number(guests), busy, needsSpace ? undefined : request)
  const available = options.filter(option => !option.reason)
  const chosen = available.find(option => option.point.id === point)?.point
  const title = request ? 'Confirmă cererea' : row ? 'Modifică rezervarea' : 'Rezervare nouă'

  function changeKind(next: Place['kind']) {
    setKind(next)
    setPoint('')
    if (!row && (next === 'room' || kind === 'room')) setTimes(initialTimes(start.slice(0, 10) || day, next))
  }

  function changeStart(next: string) {
    const follow = end === defaultEnd(start, kind) || !end || end <= next
    setTimes({ start: next, end: follow ? defaultEnd(next, kind) : end })
  }

  async function submit(data: FormData) {
    if (!chosen || !busy) return
    const text = (key: string) => String(data.get(key) ?? '').trim()
    if (!text('name')) throw new Error('Introdu numele clientului.')
    await save(slug, chosen.id, {
      customer_name: text('name'), contact: text('contact'), notes: text('notes'),
      guests_count: Number(guests), starts_at: start, ends_at: end,
    }, row)
    saved(row && !request ? 'Rezervarea a fost actualizată.' : 'Rezervare confirmată la ' + chosen.label + '.', start.slice(0, 10))
  }

  return <ActionDialog {...dialog} title={title} submit={submit} disabled={!chosen || !busy}
    action={request ? 'Confirmă rezervarea' : 'Salvează rezervarea'}>
    {request && <p>{request.space_name || 'Alte zone'} · {kinds[kind]}<br />{interval(request)}</p>}
    {fixed && <p>Loc confirmat cu oaspetele · <strong>{fixed.point_label}</strong> · {fixed.space_name}</p>}
    <label>Nume client<input name="name" required maxLength={80} defaultValue={row?.customer_name} /></label>
    <label>Telefon sau e-mail<input name="contact" minLength={3} maxLength={120} required={!!request}
      placeholder={request ? '' : 'Opțional'} defaultValue={row?.contact} /></label>
    <div className="res-pair">
      {!request && !fixed && <label>Tip<select value={kind} onChange={event => changeKind(event.target.value as Place['kind'])}>
        {Object.entries(kinds).map(([key, name]) =>
          <option key={key} value={key} disabled={!places.some(p => p.kind === key)}>{name}</option>)}
      </select></label>}
      <label>Oaspeți<input type="number" value={guests} onChange={e => setGuests(e.target.value)}
        required min={1} max={200} step={1} inputMode="numeric" /></label>
    </div>
    <div className="res-dates">
      <label>{kind === 'room' ? 'Sosire' : 'De la'}
        <input type="datetime-local" value={start} onChange={e => changeStart(e.target.value)} required />
      </label>
      <label>{kind === 'room' ? 'Plecare' : 'Până la'}
        <input type="datetime-local" value={end} onChange={e => setTimes({ start, end: e.target.value })} required />
      </label>
      <small>Ora României</small>
    </div>
    {needsSpace && <p role="status">Spațiul solicitat nu mai are un loc de acest tip cu capacitatea necesară.
      Verifică alternativa cu oaspetele înainte de confirmare.</p>}
    {!fixed && <label>Loc rezervat
      <select value={chosen?.id ?? ''} required disabled={!busy} onChange={e => setPoint(e.target.value)}>
        <option value="">Alege locul</option>
        {options.map(({ point: p, reason }) => <option key={p.id} value={p.id} disabled={!!reason}>
            {[p.label, p.area, capacity(p.seats), reason === 'Rezervat' && p.visit && start <= localNow() ?
              'Ocupat acum' : reason].filter(Boolean).join(' · ')}
        </option>)}
      </select>
    </label>}
    <div aria-live="polite" className="res-hint">
      {error ? <span className="error">{error}</span> : !busy ? 'Verific disponibilitatea…' :
        fixed ? chosen ? 'Locul confirmat este disponibil în acest interval.'
          : 'Locul confirmat nu este disponibil pentru acest interval sau număr de oaspeți.' :
        !available.length ? 'Nu există un loc disponibil pentru acest interval și număr de oaspeți.' :
          chosen?.visit ? 'Aici este o vizită în curs. Verifică eliberarea locului la sosire.' :
            'Opțiuni disponibile pentru acest interval · ' + available.length}
      {error && start && end > start && end > localNow() &&
        <button type="button" className="text-button" onClick={dialog.refresh}>Reverifică</button>}
    </div>
    <label>Observații<textarea name="notes" maxLength={300} rows={2} defaultValue={row?.notes} /></label>
  </ActionDialog>
}

type DecisionProps = DialogProps & { row: Reservation, mode: Action, saved: Props['saved'] }

export function Decision({ row, mode, saved, ...dialog }: DecisionProps) {
  const pending = row.status === 'pending'
  const action = mode === 'arrive' ? 'Înregistrează sosirea' : mode === 'no_show' ? 'Marchează neprezentarea' :
    pending ? 'Respinge cererea' : 'Anulează rezervarea'
  const message = mode === 'arrive' ? 'Vizita a fost deschisă. PIN-ul este disponibil în planul locației.' :
    mode === 'no_show' ? 'Neprezentarea a fost înregistrată.' : pending ? 'Cerere respinsă.' : 'Rezervare anulată.'
  return <ActionDialog {...dialog} action={action} title={action + '?'} danger={mode !== 'arrive'}
    submit={async () => { await act(row, mode); saved(message) }}
    secondary={<button type="button" className="text-button" onClick={dialog.close}>Înapoi</button>}>
    <p>{row.customer_name} · {people(row.guests_count)}<br />{row.point_label || row.space_name || kinds[row.kind]}</p>
    <p>{interval(row)}</p>
    <p>{mode === 'arrive' ? 'Se deschide vizita și se ocupă locul.' : pending
      ? 'Clientul va vedea răspunsul în meniul localului.' : 'Locul va fi disponibil pentru alte rezervări.'}</p>
  </ActionDialog>
}
