import { useEffect, useState, type ReactNode } from 'react'
import { ArrowUpRight, BookOpen, Check, Copy, LogOut, MapPin, Pencil, Plus, Settings2, Users } from 'lucide-react'
import { Brand } from '../../shared/ui/Brand'
import { Problem, Waiting } from '../../shared/ui/Feedback'
import { IconButton } from '../../shared/ui/IconButton'
import { PRODUCT_NAME } from '../../shared/product'
import { listVenues, type Venue } from '../service/api'
import { destinations, type Edit } from './api'
import { LocationEditor } from './LocationEditor'
import './locations.css'

type Props = { slug?: string, children: (slug: string) => ReactNode, logout: () => void }

function LocationRow({ venue, edit }: { venue: Venue, edit: () => void }) {
  const path = '/servire/' + venue.slug
  const [copied, setCopied] = useState<'done' | 'manual'>()
  const url = location.origin + path
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied('done')
    } catch { setCopied('manual') }
  }
  useEffect(() => {
    if (copied !== 'done') return
    const handle = window.setTimeout(() => setCopied(undefined), 2500)
    return () => clearTimeout(handle)
  }, [copied])

  return <li className="location-row">
    <div className="location-info">
      <div>
        <h2>{venue.name}</h2>
        {venue.address && <p><MapPin size={16} aria-hidden />{venue.address}</p>}
      </div>
      <IconButton label={'Configurează ' + venue.name} onClick={edit}><Settings2 /></IconButton>
    </div>
    <div className="location-actions">
      <a href={'/admin/' + venue.slug}><BookOpen />Meniu</a>
      <a href={path + '#echipa'}><Users />Echipă</a>
      <a href={path + '#stoc'}>Gestiune</a>
      <a href={path + '#sala'}>Plan</a>
    </div>
    <div className="location-launch">
      <a className="primary" href={path}>Deschide aplicația <ArrowUpRight /></a>
      <IconButton label={'Copiază linkul echipei pentru ' + venue.name} onClick={copy}>
        {copied === 'done' ? <Check /> : <Copy />}
      </IconButton>
      <p role="status">{copied === 'done' ? 'Link copiat' : 'Pornire · ' + destinations[venue.home]}</p>
      {copied === 'manual' && <input readOnly aria-label="Linkul echipei" value={url} onFocus={e => e.target.select()} />}
    </div>
  </li>
}

export default function Locations({ slug, children, logout }: Props) {
  const [venues, setVenues] = useState<Venue[]>()
  const [edit, open] = useState<Edit>()
  const [version, refresh] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    listVenues(signal).then(data => {
      if (signal.aborted) return
      setVenues(data.filter(v => v.role === 'admin'))
      if (!slug) document.title = 'Locații · ' + PRODUCT_NAME
    }).catch(() => {
      if (!signal.aborted) setError('Nu am putut încărca locațiile.')
    })
    return () => controller.abort()
  }, [slug, version])
  if (error) return <Problem message={error} />
  if (!venues) return <Waiting />
  const first = venues[0]
  if (!first || (slug && !venues.some(v => v.slug === slug))) {
    return <main className="message dv"><Brand /><p>Nu ai acces la administrarea acestei locații.</p>
      <a className="primary" href="/admin">Locațiile mele</a></main>
  }
  if (slug) return children(slug)

  return <div className="dv locations">
    <header><div className="location-wrap">
      <Brand />
      <a href="/servire">Spațiul echipei <ArrowUpRight /></a>
      <IconButton label="Ieși din cont" onClick={logout}><LogOut /></IconButton>
    </div></header>
    <main className="location-wrap">
      <div className="location-heading">
        <h1>{first.organization}</h1>
        <IconButton label="Redenumește organizația" onClick={() => open({ type: 'organization', venue: first })}>
          <Pencil />
        </IconButton>
      </div>
      <div className="location-tools">
        <h2>Locații <span>{venues.length}</span></h2>
        <button className="primary" onClick={() => open({ type: 'location' })}><Plus />Adaugă locație</button>
      </div>
      <ul className="location-list">{venues.map(v =>
        <LocationRow key={v.slug} venue={v} edit={() => open({ type: 'location', venue: v })} />)}
      </ul>
    </main>
    {edit && <LocationEditor edit={edit} close={() => open(undefined)}
      saved={() => { open(undefined); refresh(value => value + 1) }} />}
  </div>
}
