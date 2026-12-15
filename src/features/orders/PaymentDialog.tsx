import { useState, type FormEvent } from 'react'
import { Dialog } from '../../shared/ui/Dialog'
import { newId } from '../../shared/id'
import { recordPayment } from './api'
import { lei, methods, parseAmount, type Method } from './model'
import { useSave } from './useFeed'

type Props = {
  visitId: string
  label: string
  due: number
  room: boolean
  parties: number
  splitRemaining: number
  refresh: () => void
  close: () => void
  done: (amount: number, partsLeft: number) => void
}

export function PaymentDialog({ visitId, label, due, room, parties, splitRemaining, refresh, close, done }: Props) {
  const [original] = useState(due)
  const [requestId] = useState(newId)
  const [mode, setMode] = useState(splitRemaining > 1 && splitRemaining <= due ? 'split' : 'full')
  const [parts, setParts] = useState(String(Math.max(splitRemaining || parties, 2)))
  const [partial, setPartial] = useState('')
  const [tip, setTip] = useState('')
  const [method, setMethod] = useState<Method>('cash')
  const { busy, error, save } = useSave(refresh)
  const count = /^\d+$/.test(parts) ? Number(parts) : 0
  const canSplit = count >= 2 && count <= original
  const amount = mode === 'full' ? original : mode === 'partial' ? parseAmount(partial)
    : canSplit ? Math.ceil(original / count) : null
  const extra = tip.trim() === '' ? 0 : parseAmount(tip)
  const changed = due !== original
  const valid = amount !== null && amount > 0 && amount <= due && amount <= 2147483647 && extra !== null

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid || busy || changed) return
    void save(() => recordPayment({
      visit_id: visitId, amount_bani: amount, tip_bani: extra, method, request_id: requestId,
    }), () => done(amount, mode === 'split' ? count - 1 : 0))
  }

  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title">Încasare · {label}</h2>
    <p>Rest de plată {lei(due)}. Înregistrează doar suma deja încasată.</p>
    <form className="edit-form" onSubmit={submit}>
      <label>Cât s-a achitat?
        <select value={mode} onChange={event => setMode(event.target.value)} disabled={busy}>
          <option value="full">Tot restul</option>
          <option value="partial">O sumă la alegere</option>
          <option value="split" disabled={original < 2}>O parte egală</option>
        </select>
      </label>
      {mode === 'partial' && <label>Sumă fără bacșiș (lei)
        <input required inputMode="decimal" value={partial} disabled={busy} onChange={event => setPartial(event.target.value)} />
      </label>}
      {mode === 'split' && <>
        <label>La câte persoane împarți restul?
          <input required inputMode="numeric" value={parts} disabled={busy} onChange={event => setParts(event.target.value)} />
        </label>
        {canSplit && amount !== null
          ? <p>Înregistrezi o singură parte de {lei(amount)}. Rămân {lei(original - amount)} de achitat.</p>
          : <p className="error">Alege cel puțin două persoane și minimum un ban de persoană.</p>}
      </>}
      <label>Metodă
        <select value={method} disabled={busy} onChange={event => setMethod(event.target.value as Method)}>
          <option value="cash">{methods.cash}</option>
          <option value="card">{methods.card}</option>
          {room && <option value="room">{methods.room}</option>}
        </select>
      </label>
      <label>Bacșiș (lei, opțional)
        <input inputMode="decimal" value={tip} placeholder="0" disabled={busy} onChange={event => setTip(event.target.value)} />
      </label>
      {changed && <p className="error" role="alert">Nota s-a schimbat. Închide și verifică încasările.</p>}
      {mode === 'partial' && partial && (amount === null || amount < 1 || amount > due) &&
        <p className="error">Introdu o sumă între 0,01 lei și {lei(due)}, cu cel mult două zecimale.</p>}
      {amount !== null && amount > 2147483647 && <p className="error">Împarte suma în plăți mai mici.</p>}
      {extra === null && <p className="error">Introdu bacșișul cu cel mult două zecimale.</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="dv-tools">
        <button className="primary" disabled={busy || changed || !valid}>
          {busy ? 'Se înregistrează…' : valid ? 'Înregistrează ' + lei(amount + extra) : 'Înregistrează plata'}
        </button>
        <button type="button" className="back" onClick={close} disabled={busy}>Renunță</button>
      </div>
    </form>
  </Dialog>
}
