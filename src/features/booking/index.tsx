import { useLayoutEffect, useRef, useState } from 'react'
import { CalendarDays, Plus, RefreshCw } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { PointGallery } from '../media'
import { kindName, statusLabel } from './api'
import { BookingForm } from './BookingForm'
import { bookingDate } from './time'
import { useBooking, useTracking } from './useBooking'
import './booking.css'

function Tracking({ slug, token, dismiss }: { slug: string, token: string, dismiss: () => void }) {
  const { booking, failed, refresh, answer, answering, answerError } = useTracking(token)
  const offer = booking?.status === 'pending' ? booking.alternative : null
  return <section className="booking-entry">
    {booking && <div className="booking-status" role="status">
      <strong>{offer ? 'Personalul propune alt loc' : statusLabel[booking.status]}</strong>
      <span>{kindName[booking.kind]}{booking.space_name && ' · ' + booking.space_name}
        {' · '}{booking.guests_count === 1 ? 'o persoană' : booking.guests_count + ' persoane'}</span>
      <span>{bookingDate.formatRange(new Date(booking.starts_at), new Date(booking.ends_at))}</span>
      <small>Ora Bucureștiului</small>
      {booking.status === 'pending' && booking.preferred_label && <span>Loc preferat · {booking.preferred_label}</span>}
      {booking.point_label && <span>Loc alocat · {booking.point_label}</span>}
    </div>}
    {offer ? <div className="booking-offer">
      <strong>{[offer.label, offer.space_name, offer.level_name].filter(Boolean).join(' · ')}</strong>
      <PointGallery key={offer.point_id} pointId={offer.point_id} slug={slug}/>
      <p>{offer.available ? 'Același interval și număr de persoane. Acceptarea confirmă rezervarea.'
        : 'Locul propus nu mai este disponibil.'} Dacă refuzi, cererea rămâne în așteptare.</p>
      {answerError && <p role="alert" className="error">{answerError}</p>}
      <button className="primary" disabled={!offer.available || answering || failed}
        onClick={() => answer(true)}>Acceptă și confirmă</button>
      <button className="text-button" disabled={answering || failed} onClick={() => answer(false)}>Refuză propunerea</button>
    </div> : booking?.status === 'pending' && <p>Personalul a primit cererea. Confirmarea va apărea aici.</p>}
    {failed ? <p role="alert" className="error">Nu am putut verifica starea rezervării.</p>
      : booking === null ? <p role="alert">Nu am găsit cererea. Verifică din nou înainte de a trimite alta.</p>
      : !booking && <p role="status">Se verifică rezervarea…</p>}
    <button className="text-button" onClick={refresh} disabled={answering}><RefreshCw aria-hidden="true"/>Actualizează</button>
    <details>
      <summary>Ascunde cererea</summary>
      <p>Vei pierde accesul la această cerere în acest browser. Ascunderea nu anulează rezervarea.</p>
      <button className="text-button" onClick={dismiss} disabled={answering}>Ascunde cererea</button>
    </details>
  </section>
}

// Only visible reservations fetch their status, with at most three timers.
function Bookings({ slug, tokens, dismiss }: { slug: string, tokens: string[], dismiss: (key: string) => void }) {
  const [page, setPage] = useState(0)
  const last = Math.ceil(tokens.length / 3) - 1
  const current = Math.min(page, last)
  return <>
    {tokens.slice(current * 3, current * 3 + 3).map(token =>
      <Tracking key={token} slug={slug} token={token} dismiss={() => dismiss(token)}/>)}
    {last > 0 && <nav className="booking-pages" aria-label="Pagini de rezervări">
      <button className="text-button" disabled={!current} onClick={() => setPage(current - 1)}>Înapoi</button>
      <span>{current + 1} / {last + 1}</span>
      <button className="text-button" disabled={current === last} onClick={() => setPage(current + 1)}>Înainte</button>
    </nav>}
  </>
}

function Booking({ slug }: { slug: string }) {
  const { tokens, view, show, options, failed, refresh, submit, sending, error, dismiss, clearError, uncertain } = useBooking(slug)
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    heading.current?.closest('dialog')?.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [view])
  const count = tokens.length
  const listing = view === 'list' && count > 0
  if (!count && !failed && !options?.length && !view) return null
  return <div className="guest-booking">
    <button className="booking-open" onClick={() => show(count ? 'list' : 'form')}>
      <CalendarDays aria-hidden="true"/>{count ? 'Rezervările mele (' + count + ')' : 'Solicită o rezervare'}
    </button>
    {view && <Dialog close={() => show()}>
      <h2 id="dialog-title" ref={heading} tabIndex={-1}>{listing ? 'Rezervările mele' : 'Rezervare nouă'}</h2>
      {listing ? <>
        {(failed || !!options?.length) && <button className="primary" onClick={() => show('form')}>
          <Plus aria-hidden="true"/>Rezervare nouă
        </button>}
        <Bookings slug={slug} tokens={tokens} dismiss={dismiss}/>
      </> : <>
        {count > 0 && <button className="text-button" disabled={sending} onClick={() => show('list')}>
          Înapoi la rezervările mele
        </button>}
        {failed ? <>
          <p role="alert" className="error">Nu am putut încărca opțiunile de rezervare.</p>
          <button className="text-button" onClick={refresh}>Reîncearcă</button>
        </>
        : options?.length ? <BookingForm slug={slug} options={options} submit={submit} sending={sending}
            error={error} clearError={clearError} uncertain={uncertain}/>
        : <p>Momentan nu sunt disponibile locuri pentru rezervări.</p>}
      </>}
    </Dialog>}
  </div>
}

export function GuestBooking({ slug }: { slug: string }) {
  return <Booking key={slug} slug={slug}/>
}
