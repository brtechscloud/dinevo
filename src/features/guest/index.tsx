import { useState } from 'react'
import { BellRing, Check, CircleCheck, Clock3, MapPin } from 'lucide-react'
import { logout, useSession } from '../auth'
import { useService } from './useService'
import './guest.css'

type Props = { slug: string, pointId: string }

const states = {
  pending: { icon: Clock3, text: 'Cerere trimisă' },
  accepted: { icon: Check, text: 'Cerere preluată' },
  done: { icon: CircleCheck, text: 'Cerere încheiată' },
}

function GuestAccount() {
  const session = useSession()
  const [leaving, setLeaving] = useState(false)
  const [failed, setFailed] = useState(false)
  async function signOut() {
    setLeaving(true)
    setFailed(false)
    try { await logout() }
    catch { setFailed(true) }
    finally { setLeaving(false) }
  }
  if (session === undefined) return null
  if (!session) {
    const returnTo = encodeURIComponent(location.pathname + location.search)
    return <a className="guest-account" href={'/servire?returnTo=' + returnTo}>Intră în cont</a>
  }
  return <>
    <button className="guest-account text-button" onClick={signOut} disabled={leaving}>Ieși din cont</button>
    {failed && <p className="error" role="alert">Deconectarea a eșuat.</p>}
  </>
}

function ServicePoint({ slug, pointId }: Props) {
  const { label, status, sending, active, error, retry, send } = useService(slug, pointId)
  const current = status && states[status]
  return <section className="guest-service" aria-label="Servire">
    {label === null ? <p role="alert">Acest cod QR nu mai este valabil pentru servire.</p>
      : label === undefined ? (
        error ? <button className="text-button" onClick={retry}>Reîncearcă</button>
          : <p role="status">Se verifică locul…</p>
      ) : <>
        <div className="guest-place"><MapPin aria-hidden="true" />{label}</div>
        {import.meta.env.MODE !== 'phone' && <GuestAccount />}
        <div className="guest-status" role="status">
          {current ? <><current.icon aria-hidden="true" />{current.text}</>
            : active && !error ? 'Se verifică cererea…' : null}
        </div>
        {!active && <button className="primary" type="button" disabled={sending} onClick={send}>
          <BellRing aria-hidden="true" />{sending ? 'Se trimite…' : 'Cheamă personalul'}
        </button>}
      </>}
    {error && label !== null && <p className="error" role="alert">{error}</p>}
  </section>
}

export function GuestService({ slug, pointId }: Props) {
  return <ServicePoint key={slug + ':' + pointId} slug={slug} pointId={pointId} />
}
