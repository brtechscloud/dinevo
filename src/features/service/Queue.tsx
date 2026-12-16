import { useState } from 'react'
import { BellRing, Check } from 'lucide-react'
import { advance, type ServiceRequest, type Board } from './api'
import { can } from '../../shared/permissions'

const clock = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' })

export function Queue({ board, refresh }: { board: Board, refresh: () => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function update(item: ServiceRequest) {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await advance(item)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am putut actualiza cererea.')
    } finally {
      refresh()
      setSaving(false)
    }
  }

  return <section className="service-queue" aria-label="Cereri active">
    {error && <p className="error" role="alert">{error}</p>}
    {!board.requests.length && <div className="service-empty" role="status">
      <BellRing />
      <h2>Nicio cerere în așteptare</h2>
      <p>{can(board, 'layout') && !board.points.length
          ? 'Adaugă o masă, un loc la bar sau o cameră în „Planul locației”.'
        : 'Solicitările noi apar aici automat.'}</p>
    </div>}
    <ul aria-live="polite">
      {board.requests.map(item => {
        const pending = item.status === 'pending'
        return <li key={item.id}>
          <div>
            <h2>{item.label}</h2>
            <p><time dateTime={item.created_at}>{clock.format(new Date(item.created_at))}</time>
              {' · '}{pending ? 'În așteptare' : item.mine ? 'Preluată de tine' : 'Preluată de un coleg'}</p>
          </div>
          {(pending || item.mine || board.staff_role === 'owner') && <button
            className={pending ? 'primary' : 'service-done'} disabled={saving} onClick={() => update(item)}>
            {pending ? 'Preia' : <><Check />Încheie</>}
          </button>}
        </li>
      })}
    </ul>
  </section>
}
