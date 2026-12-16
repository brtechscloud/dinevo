import { useCallback, useState, type FormEvent } from 'react'
import { Dialog } from '../../shared/ui/Dialog'
import { orderHistory, saveCustomer } from './api'
import { Pager, ReadState } from './Controls'
import { customerCode, dateTime, lei, type Customer } from './model'
import { useRead } from './useRead'

type Props = {
  slug: string
  customer: Customer
  revision: number
  finance: boolean
  close: () => void
  saved: () => void
}

function History({ slug, customer, revision, finance }: Pick<Props, 'slug' | 'customer' | 'revision' | 'finance'>) {
  const [page, change] = useState(0)
  const read = useCallback((signal: AbortSignal) =>
    orderHistory(slug, customer.ref, page, signal), [slug, customer.ref, page])
  const { data, error, retry } = useRead(read, revision)
  return <section className="dv-section dv-history">
    <h3>Istoricul comenzilor</h3>
    <ReadState error={error} retry={retry} loading={!data} />
    {data && <>
      {!data.length && <p>Clientul nu a trimis comenzi.</p>}
      {data.map(order => <article key={order.order_id}>
        <div><strong>{order.point_label}</strong>{finance && <strong>{lei(order.total_bani)}</strong>}</div>
        <p>{order.items}</p>
        <small>{dateTime(order.ordered_at)} · {order.settled ? 'Vizită închisă' : 'Vizită activă'}</small>
      </article>)}
      <Pager page={page} change={change} total={data[0]?.total_rows ?? 0} size={10} />
    </>}
  </section>
}

export function CustomerDialog({ slug, customer, revision, finance, close, saved }: Props) {
  const [nickname, setNickname] = useState(customer.nickname)
  const [notes, setNotes] = useState(customer.preferences)
  const [spend, setSpend] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const points = Number(spend)
  const changed = nickname.trim() !== customer.nickname || notes.trim() !== customer.preferences || points > 0

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !changed) return
    setBusy(true)
    setError('')
    try {
      await saveCustomer(slug, customer, nickname.trim(), notes.trim(), points)
      saved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am putut salva fișa.')
      setBusy(false)
    }
  }

  return <Dialog close={() => !busy && close()}>
    <h2 id="dialog-title">Fișa clientului</h2>
    <p>{customerCode(customer)} · {customer.last_point} · {dateTime(customer.last_seen)}</p>
    <form className="dv-section" onSubmit={submit}>
      <label>Nume în local
        <input value={nickname} maxLength={60} disabled={busy} onChange={event => setNickname(event.target.value)} />
      </label>
      <label>Preferințe
        <textarea value={notes} rows={3} maxLength={500} disabled={busy} onChange={event => setNotes(event.target.value)} />
      </label>
      <div className="dv-balance">
        <strong>Puncte disponibile · {customer.available_points}</strong>
        <p>Puncte folosite · {customer.redeemed}</p>
      </div>
      {customer.available_points > 0 && <label>Puncte de folosit acum
        <input type="number" inputMode="numeric" min={0} step={1} max={customer.available_points} value={spend}
          placeholder="0" disabled={busy} onChange={event => setSpend(event.target.value)} />
        <small>Înregistrează aici recompensa oferită în local. Nota de plată rămâne neschimbată.</small>
      </label>}
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" type="submit" disabled={!changed || busy}>
        {busy ? 'Se salvează…' : points > 0 ? 'Salvează și scade ' + points + (points === 1 ? ' punct' : ' puncte') : 'Salvează fișa'}
      </button>
    </form>
    <History slug={slug} customer={customer} revision={revision} finance={finance} />
  </Dialog>
}
