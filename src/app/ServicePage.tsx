import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, LogOut } from 'lucide-react'
import { SessionGate } from '../features/auth'
import { listVenues, type Venue } from '../features/service/api'
import { useBoard } from '../features/service/useBoard'
import { Queue } from '../features/service/Queue'
import { JoinTeam, TeamTools } from '../features/team'
import { PRODUCT_NAME } from '../shared/product'
import { Brand } from '../shared/ui/Brand'
import { IconButton } from '../shared/ui/IconButton'
import { Problem, Waiting } from '../shared/ui/Feedback'
import './service.css'

function VenueBoard({ slug, reload }: { slug: string, reload: () => void }) {
  const { board, error, refresh } = useBoard(slug, reload)
  if (!board) return <p role="status">{error || 'Se încarcă cererile…'}</p>
  return <>
    {board.role === 'admin' && <div className="service-tools">
      <TeamTools slug={slug} points={board.points} staff={board.staff} refresh={refresh} />
    </div>}
    {error && <p role="alert" className="error">{error}</p>}
    <Queue board={board} refresh={refresh} />
  </>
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
    document.title = 'Servire · ' + PRODUCT_NAME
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
  return <>
    <header>
      <div className="wrap header-inner">
        <Brand name={current?.name} />
        <nav className="actions" aria-label="Cont">
          {current && <a className="back" href={'/m/' + current.slug}>Meniu</a>}
          {current?.role === 'admin' && <a href="/admin" className="admin-link">Administrare</a>}
          <IconButton label="Ieși din cont" onClick={logout}><LogOut /></IconButton>
        </nav>
      </div>
    </header>
    <main className="wrap service-page">
      <div className="title-row">
        <div>
          <p className="service-role">{!current ? 'Client' : current.role === 'admin' ? 'Administrator' : 'Ospătar'}</p>
          <h1>{current ? 'Cereri de servire' : 'Contul meu'}</h1>
        </div>
        {venues.length > 1 && <span className="select-field">
          <select aria-label="Local" value={current.slug} onChange={event => setSelected(event.target.value)}>
            {venues.map(v => <option key={v.slug} value={v.slug}>
              {v.name} · {v.role === 'admin' ? 'Administrator' : 'Ospătar'}
            </option>)}
          </select>
          <ChevronDown aria-hidden="true"/>
        </span>}
      </div>
      {current
        ? <VenueBoard key={current.slug} slug={current.slug} reload={reload} />
        : <p>Scanează codul QR de la masă, de la bar sau din cameră pentru a solicita servirea.</p>}
      <div className="service-links">
        <JoinTeam joined={reload} />
        {!current && <a className="back" href="/admin">Creează un local</a>}
        {!current && <a className="back" href="/m/miez">Meniu demonstrativ</a>}
      </div>
    </main>
  </>
}

export default function ServicePage({ returnTo }: { returnTo?: string }) {
  return <SessionGate returnTo={returnTo}>{logout => <Workspace logout={logout} />}</SessionGate>
}
