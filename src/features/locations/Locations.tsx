import { useEffect, useState, type ReactNode } from 'react'
import { ArrowUpRight, BookOpen, Building2, Check, Copy, LogOut, MapPin, Pencil, Plus, Settings2, Users } from 'lucide-react'
import { Brand } from '../../shared/ui/Brand'
import { Problem, Waiting } from '../../shared/ui/Feedback'
import { IconButton } from '../../shared/ui/IconButton'
import { PRODUCT_NAME } from '../../shared/product'
import type { Venue } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import { listVenues } from '../service'
import { destinations, listCompanies, type Company, type Edit } from './api'
import { Companies } from './Companies'
import { LocationEditor } from './LocationEditor'
import './locations.css'

type Props = { slug?: string, children: (slug: string, owner: boolean) => ReactNode, logout: () => void }

function LocationRow({ venue, company, edit }: { venue: Venue, company?: Company, edit: () => void }) {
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
        {company && <p><Building2 size={16} aria-hidden />{company.name} · CIF {company.cif}</p>}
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
  const [companies, setCompanies] = useState<Company[]>()
  const [companyError, setCompanyError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    listVenues(signal).then(data => {
      if (signal.aborted) return
      setVenues(data.filter(v => slug ? can(v, 'catalog') : v.staff_role === 'owner'))
      if (!slug) document.title = 'Locații · ' + PRODUCT_NAME
    }).catch(() => {
      if (!signal.aborted) setError('Nu am putut încărca locațiile.')
    })
    return () => controller.abort()
  }, [slug, version])

  useEffect(() => {
    if (slug) return
    const controller = new AbortController()
    const { signal } = controller
    listCompanies(signal).then(result => {
      if (!signal.aborted) setCompanies(result)
    }).catch(() => {
      if (signal.aborted) return
      setCompanies(undefined)
      setCompanyError(true)
    })
    return () => controller.abort()
  }, [slug, version])

  function reload() {
    open(undefined)
    setCompanyError(false)
    refresh(value => value + 1)
  }
  if (error) return <Problem message={error} />
  if (!venues) return <Waiting />
  const first = venues[0]
  if (!first || (slug && !venues.some(v => v.slug === slug))) {
    return <main className="message dv"><Brand /><p>Nu ai acces la administrarea acestei locații.</p>
      <a className="primary" href="/admin">Locațiile mele</a></main>
  }
  if (slug) return children(slug, venues.find(v => v.slug === slug)?.staff_role === 'owner')
  const assigned = new Map(companies?.flatMap(company => company.locations.map(id => [id, company] as const)))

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
        <LocationRow key={v.slug} venue={v} company={assigned.get(v.slug)}
          edit={() => open({ type: 'location', venue: v })} />)}
      </ul>
      {companies ? <Companies companies={companies} venues={venues} assigned={assigned} reload={reload} />
        : companyError ? <div className="companies dv-tools">
          <p role="alert" className="error">Nu am putut încărca firmele.</p>
          <button className="text-button" onClick={reload}>Reîncearcă</button>
        </div> : <p className="companies" role="status">Se încarcă firmele…</p>}
    </main>
    {edit && <LocationEditor edit={edit} close={() => open(undefined)} saved={reload} />}
  </div>
}
