import { useEffect, useState } from 'react'
import { ChevronDown, List, Map as MapIcon, RefreshCw } from 'lucide-react'
import { IconButton } from '../../shared/ui/IconButton'
import { PointGallery } from '../media'
import { getPlan, type Candidate, type Plan, type Search } from './api'
import { LocationMap } from './LocationMap'

function usePlan(slug: string, search: Search) {
  const [plan, setPlan] = useState<Plan>()
  const [error, setError] = useState('')
  const [revision, retry] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    getPlan(slug, search, request.signal).then(result => {
      if (!request.signal.aborted) setPlan(result)
    }).catch(reason => {
      if (!request.signal.aborted) setError(reason.message)
    })
    return () => request.abort()
  }, [slug, search, revision])
  function refresh() {
    setError('')
    setPlan(undefined)
    retry(value => value + 1)
  }
  return { plan, error, refresh }
}

const capacity = (point: Candidate) => point.capacity === 1 ? '1 loc' : point.capacity + ' locuri'

type Props = {
  slug: string, search: Search, previous?: Candidate, proceed: (point?: Candidate) => void
}

export function PlacePicker({ slug, search, previous, proceed }: Props) {
  const { plan, error, refresh } = usePlan(slug, search)
  const [floor, setFloor] = useState(previous?.level_id)
  const [chosen, choose] = useState(previous?.point_id)
  const [list, setList] = useState(false)

  if (error) return <>
    <p role="alert" className="error">{error}</p>
    <button className="text-button" onClick={refresh}>Reîncearcă</button>
  </>
  if (!plan) return <p role="status">Căutăm locuri pentru intervalul ales…</p>

  const { points, levels } = plan
  const floors = levels.filter(level => points.some(p => p.level_id === level.id))
  const unplaced = points.filter(p => !floors.some(level => level.id === p.level_id))
  const initial = points.find(p => p.available) ?? points[0]
  const level = floors.find(item => item.id === (floor === undefined ? initial?.level_id : floor))
    ?? (!unplaced.length ? floors[0] : undefined)
  const visible = level ? points.filter(p => p.level_id === level.id) : unplaced
  const available = visible.filter(p => p.available).length
  const picked = visible.find(p => p.point_id === chosen && p.available)
  const pick = (id: string) => choose(chosen === id ? undefined : id)

  return <div className="booking-picker">
    {floors.length > 0 && <label>Nivel
      <span className="select-field">
        <select value={level?.id ?? ''} onChange={event => {
          setFloor(event.target.value || null)
          choose(undefined)
        }}>
          {floors.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          {!!unplaced.length && <option value="">Alte zone</option>}
        </select>
        <ChevronDown aria-hidden="true"/>
      </span>
    </label>}
    <div className="location-tools">
      {level && <div className="location-switch">
        <button aria-pressed={!list} onClick={() => setList(false)}><MapIcon/>Plan</button>
        <button aria-pressed={list} onClick={() => setList(true)}><List/>Listă</button>
      </div>}
      <div>
        <small>{available} din {visible.length} libere</small>
        <IconButton label="Actualizează disponibilitatea" onClick={refresh}><RefreshCw/></IconButton>
      </div>
    </div>
    {level && !list
      ? <LocationMap key={level.id} level={level} points={visible} chosen={picked?.point_id} pick={pick}/>
      : <div className="location-list" role="group" aria-label="Locuri">
        {visible.map(p => <button key={p.point_id} aria-pressed={p.point_id === picked?.point_id}
          disabled={!p.available} onClick={() => pick(p.point_id)}>
          <strong>{p.label}</strong><span>{capacity(p)} · {p.available ? 'Liber' : 'Indisponibil'}</span>
        </button>)}
      </div>}
    {!available && <p>Nu sunt locuri libere aici. Poți trimite o cerere fără preferință.</p>}
    {picked ? <>
      <div className="location-tools" role="status">
        <strong>{picked.label} · {capacity(picked)}</strong>
        <button className="text-button" onClick={() => choose(undefined)}>Renunță la alegere</button>
      </div>
      <PointGallery key={picked.point_id} slug={slug} pointId={picked.point_id}/>
    </> : available > 0 && <p>Alege un loc sau lasă personalul să decidă.</p>}
    <button className="primary" onClick={() => proceed(picked)}>
      {picked ? 'Continuă cu ' + picked.label : 'Continuă fără preferință'}
    </button>
  </div>
}
