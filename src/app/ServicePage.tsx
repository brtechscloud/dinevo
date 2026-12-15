import { Suspense, useCallback, useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, LogOut, Menu, Store, X } from 'lucide-react'
import { SessionGate } from '../features/auth'
import { listVenues, type Venue } from '../features/service/api'
import { Alerts } from '../features/service/Alerts'
import { useBoard } from '../features/service/useBoard'
import { JoinTeam } from '../features/team'
import { PRODUCT_NAME } from '../shared/product'
import { Brand } from '../shared/ui/Brand'
import { IconButton } from '../shared/ui/IconButton'
import { Problem, Waiting } from '../shared/ui/Feedback'
import { currentSection, Sections } from './sections'
import './service.css'

type Props = {
  venues: Venue[]
  current: Venue
  select: (slug: string) => void
  reload: (slug?: string) => void
  logout: () => void
}

function VenueBoard({ venues, current, select, reload, logout }: Props) {
  const { slug } = current
  const { board, error, refresh, revision, live } = useBoard(slug, reload)
  const [hash, setHash] = useState(location.hash)
  const [expanded, setExpanded] = useState(false)
  const page = currentSection(board?.role ?? current.role, hash)
  const Screen = page.screen

  useEffect(() => {
    const navigate = () => {
      setHash(location.hash)
      setExpanded(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  useEffect(() => {
    document.title = [PRODUCT_NAME, page.label, current.name].join(' · ')
  }, [page, current.name])

  if (!board) return error ? <Problem message={error} retry={refresh} /> : <Waiting />
  const me = board.staff.find(member => member.mine)
  const role = board.role === 'admin' ? 'Administrator' : 'Ospătar'
  return <div className="dv workspace" onKeyDown={e => { if (e.key === 'Escape') setExpanded(false) }}>
    <header className="workspace-header">
      <IconButton className="nav-toggle" aria-expanded={expanded} aria-controls="workspace-nav"
        label={expanded ? 'Închide navigarea' : 'Deschide navigarea'} onClick={() => setExpanded(!expanded)}>
        {expanded ? <X /> : <Menu />}
      </IconButton>
      <Brand />
      <div className="venue-picker">
        {venues.length === 1 ? <strong>{current.name}</strong> : <span className="select-field">
          <select aria-label="Local activ" value={slug} onChange={event => select(event.target.value)}>
            {venues.map(v => <option key={v.slug} value={v.slug}>{v.name}</option>)}
          </select>
          <ChevronDown aria-hidden />
        </span>}
        <span>{me ? me.name + ' · ' : ''}{role}</span>
      </div>
      <a className="back" href={'/m/' + slug} target="_blank" rel="noopener">Vezi meniul <ArrowUpRight /></a>
      <IconButton label="Ieși din cont" onClick={logout}><LogOut /></IconButton>
    </header>
    <aside id="workspace-nav" className={expanded ? 'sidebar expanded' : 'sidebar'}>
      <Sections board={board} active={page.href} close={() => setExpanded(false)} />
      <JoinTeam joined={reload} />
    </aside>
    <main className="workspace-body" key={page.href}>
      <div className="workspace-title">
        <h1>{page.label}</h1>
        {me && <a className="shift-link" href="#echipa">{me.shift_since ? 'În tură' : 'Începe tura'}</a>}
        <span className="sync-status" data-live={live && !error}>
          {error ? 'Fără conexiune' : live ? 'În timp real' : 'Sincronizare periodică'}
        </span>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      <Suspense fallback={<p role="status">Se încarcă…</p>}>
        <Screen slug={slug} board={board} refresh={refresh} revision={revision} />
      </Suspense>
    </main>
    <Alerts board={board} />
  </div>
}

function Workspace({ logout }: { logout: () => void }) {
  const [venues, setVenues] = useState<Venue[]>()
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const reload = useCallback((slug = '') => {
    setSelected(slug)
    setVenues(undefined)
  }, [])

  useEffect(() => {
    if (venues) return
    const controller = new AbortController()
    const { signal } = controller
    listVenues(signal).then(items => {
      if (!signal.aborted) setVenues(items)
    }).catch(() => {
      if (!signal.aborted) setError('Nu am putut încărca localurile.')
    })
    return () => controller.abort()
  }, [venues])

  if (error) return <Problem message={error} />
  if (!venues) return <Waiting />
  const current = venues.find(v => v.slug === selected) ?? venues.find(v => v.role === 'admin') ?? venues[0]
  if (!current) return <main className="dv message start-work">
    <Brand />
    <h1>Contul meu</h1>
    <p>Ai un local sau lucrezi într-o echipă?</p>
    <a className="primary" href="/admin"><Store />Creează un local</a>
    <JoinTeam joined={reload} />
    <a className="back" href="/m/miez">Vezi meniul demonstrativ</a>
    <button className="back" onClick={logout}><LogOut />Ieși din cont</button>
  </main>

  return <VenueBoard key={current.slug} venues={venues} current={current}
    select={setSelected} reload={reload} logout={logout} />
}

export default function ServicePage({ returnTo }: { returnTo?: string }) {
  return <SessionGate returnTo={returnTo}>{logout => <Workspace logout={logout} />}</SessionGate>
}
