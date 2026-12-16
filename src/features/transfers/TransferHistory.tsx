import { useState } from 'react'
import { resolveTransfer } from './api'
import { date, format, labels, lotLabel, type Decision, type Transfer } from './model'

export function TransferHistory({
  slug,
  venueId,
  transfers,
  saved,
}: {
  slug: string
  venueId: string
  transfers: Transfer[]
  saved: () => void
}) {
  const [decision, setDecision] = useState<Decision>()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function choose(id: string, action: Decision['action']) {
    setError('')
    setReason('')
    setDecision({ id, action })
  }
  async function submit() {
    if (!decision || (decision.action !== 'receive' && !reason.trim())) return
    setBusy(true)
    setError('')
    try {
      await resolveTransfer(slug, decision, reason)
      setDecision(undefined)
      setReason('')
      saved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirmarea lipsește. Actualizează lista.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="dv-surface dv-section">
      <h3>Istoric transferuri</h3>
      {!transfers.length && <p>Nu există transferuri.</p>}
      {transfers.map((t) => (
        <article key={t.id} className="dv-section">
          <strong>
            {t.source_label} → {t.destination_label}
          </strong>
          <span>
            {labels[t.status]} · {date(t.created_at)}
          </span>
          <small title={t.id}>Transfer #{t.id.slice(0, 8).toUpperCase()}</small>
          {t.lines.map((l, i) => (
            <div key={i}>
              <span>{l.name} · {format(l.quantity)} {l.unit}</span>
              <ul>
                {l.lots.map((lot) => (
                  <li key={lot.lot_id}>
                    {lotLabel(lot)} · {format(lot.quantity)} {l.unit}
                    {!lot.lot_code && ' · ' + lot.lot_id.slice(0, 6)}
                    {lot.legacy && ' · transfer anterior evidenței pe loturi'}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <details>
            <summary>Jurnal</summary>
            {t.events.map((e, i) => (
              <p key={i}>
                {labels[e.event]} · {date(e.recorded_at)} · {e.actor_name}
                {e.reason && ' · ' + e.reason}
              </p>
            ))}
          </details>
          {t.destination_venue === venueId && (
            <div className="dv-tools">
              {t.status === 'transit' && (
                <>
                  <button
                    className="dv-secondary"
                    disabled={busy}
                    onClick={() => choose(t.id, 'receive')}
                  >
                    Confirmă primirea
                  </button>
                  <button
                    className="dv-secondary"
                    disabled={busy}
                    onClick={() => choose(t.id, 'reject')}
                  >
                    Refuză
                  </button>
                </>
              )}
              {t.status === 'received' && t.can_reverse && (
                <button
                  className="dv-secondary"
                  disabled={busy}
                  onClick={() => choose(t.id, 'reverse')}
                >
                  Stornează
                </button>
              )}
            </div>
          )}
          {decision?.id === t.id && (
            <form
              className="dv-section"
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <h4>
                {decision.action === 'receive'
                  ? 'Confirmă primirea'
                  : decision.action === 'reject'
                    ? 'Refuză transferul'
                    : 'Stornează transferul'}
              </h4>
              {decision.action !== 'receive' && (
                <label>
                  Motiv
                  <input
                    required
                    maxLength={200}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              )}
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              <button className="primary" disabled={busy}>
                Confirmă
              </button>
              <button
                type="button"
                className="dv-secondary"
                disabled={busy}
                onClick={() => setDecision(undefined)}
              >
                Anulează
              </button>
            </form>
          )}
        </article>
      ))}
    </div>
  )
}
