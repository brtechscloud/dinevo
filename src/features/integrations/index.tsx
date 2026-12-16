import { useEffect, useState } from 'react'
import { BedDouble, Download, Plus, ReceiptText } from 'lucide-react'
import type { WorkspaceProps } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import { asLei } from '../menu/model'
import { readDay, type IntegrationDay } from './api'
import { clock, download, states, today, zone } from './model'
import { DeliveryDialog } from './DeliveryDialog'
import './integrations.css'

export function Integrations(props: WorkspaceProps) {
  if (!can(props.board, 'integrations')) return null
  return <Transfers key={props.slug + ':' + can(props.board, 'finance')} {...props} />
}

function Transfers({ slug, board, refresh, revision }: WorkspaceProps) {
  const financial = can(board, 'finance')
  const canImport = can(board, 'service')
  const [day, setDay] = useState(today)
  const [data, setData] = useState<IntegrationDay>()
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState(false)
  const [notice, setNotice] = useState('')
  const points = board.points.filter(p => p.kind !== 'room' && !p.visit)
    .sort((a, b) => Number(b.kind === 'bar') - Number(a.kind === 'bar'))

  useEffect(() => {
    if (!financial || !day) return
    const request = new AbortController()
    readDay(slug, day, request.signal).then(result => {
      if (request.signal.aborted) return
      setData(result)
      setError('')
    }).catch(() => {
      if (request.signal.aborted) return
      setData(undefined)
      setError('Nu am putut citi datele zilei.')
    })
    return () => request.abort()
  }, [day, slug, revision, financial])

  function chooseDay(value: string) {
    if (day !== value) setData(undefined)
    setDay(value)
    setError('')
    setNotice('')
  }

  return <div className="dv-section dv-transfers">
    <div className="dv-tools dv-transfers-header">
      {financial && <label>Ziua operațiunilor
        <input type="date" value={day} max={today()} onChange={event => chooseDay(event.target.value)} />
      </label>}
      {canImport && <button className="primary" disabled={!points.length} onClick={() => setDialog(true)}>
        <Plus aria-hidden /> Livrare nouă
      </button>}
    </div>
    {!canImport && !financial && <p>Importul cere acces la servire. Exporturile cer acces la date financiare.</p>}
    {canImport && !points.length && <p>Pentru o livrare ai nevoie de o masă liberă sau de un punct liber la bar.</p>}
    {notice && <p className="dv-transfers-confirmed" role="status">{notice}</p>}
    {error && <div className="dv-tools">
      <p className="error" role="alert">{error}</p>
      <button className="text-button" onClick={refresh}>Reîncarcă</button>
    </div>}
    {financial && !data && !error && <p role="status">{day ? 'Se încarcă operațiunile…' : 'Alege o zi.'}</p>}
    {data && <>
      <section className="dv-surface dv-section">
        <h2>Livrări</h2>
        {!data.deliveries.length && <p>Nicio livrare în ziua aleasă. Poți importa o comandă JSON sau o poți introduce manual.</p>}
        {data.deliveries.map(order => <div key={order.order_id} className="dv-dispatch">
          <div>
            <strong>{order.source} · {order.reference}</strong>
            <p>{clock.format(new Date(order.created_at))} · {order.point}</p>
          </div>
          <span>{states[order.status]}</span>
          <strong>{asLei(order.total_bani)} lei</strong>
        </div>)}
      </section>
      <Exports data={data} slug={slug} day={day} />
    </>}
    {dialog && <DeliveryDialog slug={slug} points={points} close={() => setDialog(false)}
      done={label => {
        setDialog(false)
        chooseDay(today())
        setNotice(label)
        refresh()
      }} />}
  </div>
}

function Exports({ data, slug, day }: { data: IntegrationDay, slug: string, day: string }) {
  const sales = data.pos.reduce((sum, receipt) =>
    sum + receipt.items.reduce((subtotal, item) => subtotal + item.quantity * item.unit_bani, 0), 0)
  const charges = data.pms.reduce((sum, payment) => sum + payment.amount_bani, 0)
  const exports = [
    { key: 'pos', Icon: ReceiptText, name: 'POS · Note închise', total: sales,
      detail: 'Produse, opțiuni, încasări și bacșișuri, grupate pe notă.' },
    { key: 'pms', Icon: BedDouble, name: 'PMS · Consum pe cameră', total: charges,
      detail: 'Doar sumele trecute pe cameră, cu un cod unic pentru fiecare transfer.' },
  ] as const

  return <section className="dv-surface dv-section">
    <h2>Exporturi</h2>
    {exports.map(({ key, name, detail, Icon, total }) => <div key={key} className="dv-export">
      <Icon aria-hidden />
      <div>
        <h3>{name}</h3>
        <p>{detail}</p>
      </div>
      <strong>{asLei(total)} lei</strong>
      <button className="dv-secondary" disabled={!data[key].length} aria-label={`Descarcă ${name} în format JSON`}
        onClick={() => download(`${key}-${slug}-${day}`, {
          venue: slug, business_day: day, time_zone: zone, currency: 'RON', [key]: data[key],
        })}>
        <Download aria-hidden /> JSON
      </button>
    </div>)}
    <p className="dv-transfer-note">Totalurile afișate exclud bacșișul. Predă fișierele sistemului partener pentru import.</p>
  </section>
}
