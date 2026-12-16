import { useEffect, useState } from 'react'
import type { WorkspaceProps } from '../../shared/workspace'
import { createCentralStore, readTransfers } from './api'
import { format, lotLabel, type Workspace } from './model'
import { TransferForm } from './TransferForm'
import { TransferHistory } from './TransferHistory'

export function Transfers(props: WorkspaceProps) {
  return <TransferPanel key={props.slug} {...props} />
}
function TransferPanel({ slug, board, revision, refresh }: WorkspaceProps) {
  const [data, setData] = useState<Workspace>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [storeName, setStoreName] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    readTransfers(slug, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result)
          setError('')
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : 'Nu am putut încărca transferurile.')
      })
    return () => controller.abort()
  }, [slug, revision, reload])
  const local = data?.stores.filter((s) => s.venue_id === board.menu_id) ?? []
  function saved(message: string) {
    setNotice(message)
    setError('')
    setReload((n) => n + 1)
    refresh()
  }
  async function createStore() {
    if (!storeName.trim()) return
    setBusy(true)
    setError('')
    try {
      await createCentralStore(slug, storeName)
      setStoreName('')
      saved('Depozit creat.')
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Verifică lista depozitelor înainte de a încerca din nou.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="dv-section">
      <h2>Transferuri de stoc</h2>
      <p>Expediază între bucătărie, bar și depozit. Stocul ajunge la destinație după confirmare.</p>
      {error && (
        <div role="alert">
          <p className="error">{error}</p>
          <button className="dv-secondary" onClick={() => setReload((n) => n + 1)}>
            Reîncarcă lista
          </button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Se încarcă transferurile…</p>}
      {data && (
        <>
          <div className="dv-surface dv-section">
            <h3>Stoc pe gestiuni</h3>
            {local.map((s) => (
              <details key={s.id}>
                <summary>{s.name}</summary>
                {data.balances
                  .filter((b) => b.store_id === s.id && b.quantity !== 0)
                  .map((b) => (
                    <p key={b.ingredient_id}>
                      {b.name} · {format(b.quantity)} {b.unit}
                      {data.lots.filter((lot) => lot.store_id === s.id && lot.ingredient_id === b.ingredient_id)
                        .map((lot) => (
                          <small key={lot.lot_id}>
                            {lotLabel(lot)} · {format(lot.quantity)} {b.unit}
                            {!lot.lot_code && ' · ' + lot.lot_id.slice(0, 6)}
                            {lot.expired && ' · Expirat'}
                          </small>
                        ))}
                    </p>
                  ))}
                {!data.balances.some((b) => b.store_id === s.id && b.quantity !== 0) && (
                  <p>Stoc gol.</p>
                )}
              </details>
            ))}
            {data.can_create_store && !local.some((s) => s.kind === 'central') && (
              <form
                className="dv-tools"
                onSubmit={(e) => {
                  e.preventDefault()
                  void createStore()
                }}
              >
                <label>
                  Nume depozit central
                  <input
                    required
                    maxLength={80}
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                  />
                </label>
                <button disabled={busy} className="dv-secondary">
                  Creează depozitul
                </button>
              </form>
            )}
          </div>
          <TransferForm
            slug={slug}
            data={data}
            venueId={board.menu_id}
            saved={() => saved('Transfer expediat. Destinația poate confirma primirea.')}
          />
          <TransferHistory
            slug={slug}
            venueId={board.menu_id}
            transfers={data.transfers}
            saved={() => saved('Transfer actualizat.')}
          />
        </>
      )}
    </section>
  )
}
