import { useRef, useState } from 'react'
import {
  ArrowRight, CircleCheck, ChevronDown, ChevronLeft, ChevronRight, FileUp, KeyRound,
  Landmark, MailOpen, RefreshCw, Search, Unplug,
} from 'lucide-react'
import { IconButton } from '../../../shared/ui/IconButton'
import type { Connection, InboxProps, Message } from './types'
import './inbox.css'

function Setup() {
  return <details className="spv-setup">
    <summary>
      <Landmark aria-hidden />
      <span>Configurare SPV<small>Accesul direct la RO e-Factura nu este configurat.</small></span>
      <ChevronDown aria-hidden />
    </summary>
    <p>După configurarea aplicației OAuth la ANAF, administratorul autorizează accesul firmei cu un certificat digital calificat.</p>
  </details>
}

type AccessProps = Pick<InboxProps, 'busy' | 'onConnect' | 'onDisconnect' | 'onRefresh'> & { connection: Connection }

function Access({ connection, busy, onConnect, onDisconnect, onRefresh }: AccessProps) {
  const [days, setDays] = useState(7)
  const { assignedCif, environment } = connection
  const connected = !!assignedCif && connection.cif === assignedCif
  return <div className="spv-access">
    <div className="spv-bar">
      <div>
        <h3><Landmark aria-hidden />RO e-Factura
          <span className="spv-mode" data-mode={environment}>{environment === 'test' ? 'Test · doar previzualizare' : 'Producție'}</span>
        </h3>
        {connected && <p>CIF {assignedCif} · <strong>SPV conectat</strong></p>}
      </div>
      {connected && <button className="back" type="button" disabled={busy} onClick={onDisconnect}
        title="Deconectează firma de la SPV"><Unplug aria-hidden />Deconectează</button>}
    </div>
    {connected ? <div className="spv-controls">
      <label>Perioadă
        <span className="select-field">
          <select value={days} disabled={busy} onChange={event => setDays(Number(event.target.value))}>
            <option value={1}>Ultima zi</option>
            <option value={7}>Ultimele 7 zile</option>
            <option value={30}>Ultimele 30 de zile</option>
            <option value={60}>Ultimele 60 de zile</option>
          </select>
          <ChevronDown aria-hidden />
        </span>
      </label>
      <button className="primary" type="button" disabled={busy} onClick={() => onRefresh(days)}>
        <RefreshCw aria-hidden />Citește mesajele SPV
      </button>
    </div> : <>
      <form className="spv-controls" onSubmit={event => {
        event.preventDefault()
        if (!busy && assignedCif) onConnect(assignedCif)
      }}>
        <label>CIF-ul firmei
          <input readOnly disabled={!assignedCif} value={assignedCif ?? ''} placeholder="Fără firmă" />
        </label>
        <button type="submit" className="dv-secondary" disabled={busy || !assignedCif}>
          <KeyRound aria-hidden />Conectează SPV
        </button>
      </form>
      <small>{assignedCif ? 'Autorizezi accesul firmei la ANAF cu un certificat digital calificat.' :
        'Asociază locația unei firme în secțiunea Firme pentru a conecta SPV.'}</small>
    </>}
  </div>
}

function Received({ created }: Pick<Message, 'created'>) {
  const fields = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(created)
  if (!fields) return <span>Dată indisponibilă</span>
  const [, year, month, day, hour, minute] = fields
  const time = hour + ':' + minute
  return <time dateTime={year + '-' + month + '-' + day + 'T' + time}>
    {day}.{month}.{year} · {time}
  </time>
}

type ReviewProps = Pick<InboxProps, 'busy' | 'onReview' | 'onOpen'>

function MessageRow({ message, busy, onReview, onOpen }: ReviewProps & { message: Message }) {
  const { supplierCif, details, id, receipt } = message
  return <li>
    <div>
      <Received created={message.created} />
      <small>Mesaj {id}</small>
    </div>
    <div>
      {supplierCif && <strong>CIF furnizor {supplierCif}</strong>}
      {details && <p>{details}</p>}
    </div>
    {receipt ? <div className="spv-recorded">
      <CircleCheck aria-hidden />
      <span>Repartizată · {receipt.invoice_number}<small>{receipt.location_name}</small>
        {onOpen && <button className="text-button" type="button" onClick={() => onOpen(message)}>Vezi factura</button>}
      </span>
    </div> : <button className="dv-secondary" type="button" onClick={() => onReview(message)} disabled={busy}
      aria-label={'Verifică factura din mesajul ' + id}>Verifică factura<ArrowRight aria-hidden /></button>}
  </li>
}

const pageSize = 10
const limit = 500
const normalize = (text: string) => text.toLocaleLowerCase('ro').normalize('NFD').replace(/\p{M}/gu, '')

function Messages({ messages, ...actions }: ReviewProps & { messages: Message[] }) {
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const query = normalize(filter.trim())
  const items = messages.slice(0, limit)
  const results = query ? items.filter(msg => normalize([
    msg.supplierCif, msg.id, msg.details, msg.receipt?.location_name, msg.receipt?.invoice_number,
  ].join(' ')).includes(query)) : items
  const last = Math.max(0, Math.ceil(results.length / pageSize) - 1)
  const current = Math.min(page, last)
  const start = current * pageSize
  const shown = results.slice(start, start + pageSize)

  function navigate(next: number) {
    setPage(next)
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'nearest' })
  }

  return <div className="spv-results">
    <div className="spv-bar">
      <h3 ref={heading} tabIndex={-1}>Mesaje SPV · {items.length}</h3>
      {(items.length > 5 || filter) && <div className="spv-search">
        <Search aria-hidden />
        <input type="search" aria-label="Caută în mesajele SPV" placeholder="CIF, mesaj, factură sau locație"
          value={filter} onChange={event => { setFilter(event.target.value); setPage(0) }} />
      </div>}
    </div>
    {items.length === limit && <small>Lista cuprinde cel mult 500 de mesaje. Poți restrânge perioada.</small>}
    {!shown.length ? <p role="status">Niciun mesaj nu corespunde căutării.</p>
      : <ul>{shown.map(message => <MessageRow key={message.id} message={message} {...actions} />)}</ul>}
    {last > 0 && <div className="spv-pages">
      <span role="status">{start + 1}–{start + shown.length} din {results.length}</span>
      <IconButton label="Pagina anterioară" disabled={current === 0} onClick={() => navigate(current - 1)}><ChevronLeft /></IconButton>
      <IconButton label="Pagina următoare" disabled={current === last} onClick={() => navigate(current + 1)}><ChevronRight /></IconButton>
    </div>}
  </div>
}

export function Inbox(props: InboxProps) {
  const { connection, messages, busy, error, notice, onUpload, onReview, onRetry } = props
  const connected = connection?.configured && !!connection.assignedCif && connection.cif === connection.assignedCif
  return <section className="spv-inbox" aria-label="Facturi primite">
    <div className="spv-bar spv-heading">
      <div>
        <h2>Facturi primite</h2>
        <small>Arhivă ZIP din SPV, XML UBL sau CSV</small>
      </div>
      <button type="button" className={connected ? 'dv-secondary' : 'primary'} onClick={onUpload}
        disabled={busy && connection?.configured}><FileUp aria-hidden />Încarcă factura</button>
    </div>
    {connection && (connection.configured
      ? <Access key={connection.environment + connection.assignedCif} {...props} connection={connection} />
      : <Setup />)}
    {busy && <p className="spv-status" role="status">{connection ? 'Se procesează cererea SPV…' : 'Se verifică accesul la SPV…'}</p>}
    {error && <div className="dv-tools" role="alert">
      <span className="error">{error}</span>
      {!connection && <button className="text-button" type="button" disabled={busy} onClick={onRetry}>Reîncearcă</button>}
    </div>}
    {notice && <p className="inv-saved" role="status">{notice}</p>}
    {connected && messages && (messages.length
      ? <Messages key={connection.cif} {...{ messages, busy, onReview }} onOpen={props.onOpen} />
      : !error && !busy && <p className="spv-status" role="status"><MailOpen aria-hidden />Nicio factură primită în perioada selectată.</p>)}
  </section>
}
