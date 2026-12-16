import { useEffect, useState } from 'react'
import type { WorkspaceProps } from '../../shared/workspace'
import { LotLossDialog } from '../stocktaking'
import { readOperations } from './api'
import {
  groupedStock,
  milli,
  money,
  quantity,
  sumAmounts,
  type Amount,
  type Location,
  type Overview,
} from './model'
import './overview.css'

const date = new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Bucharest',
})

function counted(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`
}

function total(
  locations: Location[],
  field: 'revenue_bani' | 'stock_value_bani' | 'consumption_value_bani' | 'loss_value_bani',
) {
  return sumAmounts(locations.map((location) => location.metrics[field]))
}

function knownTotal(locations: Location[], field: 'known_cost_bani' | 'known_margin_bani'): Amount {
  if (
    locations.some(
      (l) =>
        !l.metrics.access.costs || (field === 'known_margin_bani' && !l.metrics.access.finance),
    )
  )
    return null
  if (
    locations.reduce((n, l) => n + l.metrics.portions, 0) > 0 &&
    locations.every((l) => l.metrics.portions === (l.metrics.missing_cost_portions ?? 0))
  )
    return null
  const known = locations.map((l) => l.metrics[field]).filter((v): v is string => v !== null)
  return known.length ? sumAmounts(known) : null
}

function Summary({ locations }: { locations: Location[] }) {
  const missing = locations.reduce((n, l) => n + (l.metrics.missing_cost_portions ?? 0), 0)
  const metrics = locations.map((l) => l.metrics)
  const canCountMissing = metrics.every((m) => m.access.costs)
  const stockMetrics = metrics.filter((m) => m.access.stock)
  const expired = stockMetrics.reduce((n, m) => n + (m.expiry?.expired_lots ?? 0), 0)
  const expiring = stockMetrics.reduce((n, m) => n + (m.expiry?.expiring_lots ?? 0), 0)
  const cards = [
    ['Încasări fără bacșiș', total(locations, 'revenue_bani')],
    ['Valoare stoc', total(locations, 'stock_value_bani')],
    ['Consum înregistrat', total(locations, 'consumption_value_bani')],
    ['Pierderi', total(locations, 'loss_value_bani')],
    [
      missing ? 'Cost ingrediente parțial' : 'Cost ingrediente',
      knownTotal(locations, 'known_cost_bani'),
    ],
    [
      missing ? 'Marjă parțială' : 'Marjă după ingrediente',
      knownTotal(locations, 'known_margin_bani'),
    ],
  ] as const
  return (
    <section aria-label="Total locații selectate" className="ov-summary">
      <div className="ov-heading">
        <h2>Total selectat</h2>
        <span>
          {counted(locations.length, 'locație', 'locații')} ·{' '}
          {counted(metrics.reduce((n, m) => n + m.visits, 0), 'vizită închisă', 'vizite închise')}
        </span>
      </div>
      <dl className="ov-cards">
        {cards.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{money(value)}</dd>
          </div>
        ))}
      </dl>
      {!!stockMetrics.length && (
        <p className="ov-note">
          <span className={expired ? 'ov-expiry-warning' : undefined}>
            {counted(expired, 'lot expirat', 'loturi expirate')}
          </span>{' '}·{' '}
          {counted(expiring, 'lot care expiră azi sau în următoarele 7 zile', 'loturi care expiră azi sau în următoarele 7 zile')}
          {stockMetrics.length < metrics.length && ' · Doar locațiile cu acces la stoc.'}
        </p>
      )}
      {canCountMissing && missing > 0 && (
        <p className="ov-note">
          {counted(missing, 'porție', 'porții')} fără cost cunoscut. Valorile parțiale includ doar
          porțiile cu cost înregistrat.
        </p>
      )}
      <p className="ov-note">
        Valorile necunoscute sau fără acces nu intră în totaluri. Marja scade doar costul
        ingredientelor din valoarea produselor.
      </p>
    </section>
  )
}

function PhysicalStock({ locations }: { locations: Location[] }) {
  const rows = groupedStock(locations)
  const partial = locations.some((l) => !l.metrics.access.stock)
  return (
    <section className="ov-panel">
      <h2>Stoc fizic pe ingredient</h2>
      <p className="ov-note">
        Cantități grupate după nume și unitate. Marfa în tranzit rămâne la sursă până la recepție.
        {partial && ' Sunt incluse doar locațiile cu acces la stoc.'}
      </p>
      {rows.length ? (
        <div className="ov-scroll">
          <table className="ov-table">
            <thead>
              <tr>
                <th>Ingredient</th>
                <th>Bucătărie și bar</th>
                <th>Depozit</th>
                <th>În tranzit</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={JSON.stringify([row.name, row.unit])}>
                  <th scope="row">
                    {row.name} <small>{row.unit}</small>
                  </th>
                  <td>{quantity(row.service)}</td>
                  <td>{quantity(row.central)}</td>
                  <td>{quantity(row.transit)}</td>
                  <td>
                    <strong>{quantity(row.service + row.central + row.transit)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="ov-note">Nu există stoc fizic disponibil pentru afișare.</p>
      )}
    </section>
  )
}

function LocationDetails({ location, openLoss }: { location: Location; openLoss: () => void }) {
  const m = location.metrics
  return (
    <div className="ov-details">
      <dl className="ov-mini">
        <div>
          <dt>Cost ingrediente</dt>
          <dd>{m.access.costs ? money(m.known_cost_bani) : 'Fără acces'}</dd>
        </div>
        <div>
          <dt>Marjă după ingrediente</dt>
          <dd>{m.access.costs && m.access.finance ? money(m.known_margin_bani) : 'Fără acces'}</dd>
        </div>
      </dl>
      {!!m.missing_cost_portions && (
        <p className="ov-note">
          {counted(m.missing_cost_portions, 'porție', 'porții')} fără cost cunoscut. Costul și marja afișate sunt
          parțiale.
        </p>
      )}
      {m.access.stock && (
        <>
          <div className="ov-heading">
            <h3>Stoc pe depozit</h3>
            {!!m.ingredients?.length && (
              <button className="dv-secondary" onClick={openLoss}>
                Înregistrează pierdere
              </button>
            )}
          </div>
          {m.expiry && (
            <p className="ov-note">
              <span className={m.expiry.expired_lots ? 'ov-expiry-warning' : undefined}>
                {counted(m.expiry.expired_lots, 'lot expirat', 'loturi expirate')}
              </span>{' '}·{' '}
              {counted(m.expiry.expiring_lots, 'lot care expiră azi sau în următoarele 7 zile', 'loturi care expiră azi sau în următoarele 7 zile')}
            </p>
          )}
          {m.stock_rows?.length ? (
            <div className="ov-scroll">
              <table className="ov-table">
                <thead>
                  <tr>
                    <th>Ingredient</th>
                    <th>Depozit</th>
                    <th>Cantitate</th>
                    <th>Expirat</th>
                    <th>Expiră azi sau în 7 zile</th>
                    <th>Valoare</th>
                  </tr>
                </thead>
                <tbody>
                  {m.stock_rows.map((row) => (
                    <tr key={row.store_id + row.ingredient_id + row.kind}>
                      <th scope="row">{row.name}</th>
                      <td>{row.store}</td>
                      <td>
                        {quantity(milli(row.quantity))} {row.unit}
                      </td>
                      <td>{quantity(milli(row.expired_quantity))} {row.unit}</td>
                      <td>{quantity(milli(row.expiring_quantity))} {row.unit}</td>
                      <td>{m.access.costs ? money(row.value_bani) : 'Fără acces'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ov-note">Stocul este gol.</p>
          )}
          <h3>Consum înregistrat</h3>
          {m.consumption?.length ? (
            <div className="ov-scroll">
              <table className="ov-table">
                <thead>
                  <tr>
                    <th>Ingredient</th>
                    <th>Cantitate</th>
                    <th>Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {m.consumption.map((row) => (
                    <tr key={row.ingredient_id}>
                      <th scope="row">{row.name}</th>
                      <td>
                        {quantity(milli(row.quantity))} {row.unit}
                      </td>
                      <td>{m.access.costs ? money(row.value_bani) : 'Fără acces'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ov-note">Nu există consum clasificat în perioada aleasă.</p>
          )}
          <h3>Ultimele pierderi din perioadă</h3>
          {m.losses?.length ? (
            <div className="ov-scroll">
              <table className="ov-table">
                <thead>
                  <tr>
                    <th>Ingredient și motiv</th>
                    <th>Cantitate</th>
                    <th>Data</th>
                    <th>Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {m.losses.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">
                        {row.name}
                        <small>{row.reason}</small>
                      </th>
                      <td>
                        {quantity(milli(row.quantity))} {row.unit}
                      </td>
                      <td>{date.format(new Date(row.recorded_at))}</td>
                      <td>{m.access.costs ? money(row.value_bani) : 'Fără acces'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ov-note">Nu există pierderi înregistrate în perioada aleasă.</p>
          )}
        </>
      )}
    </div>
  )
}

function Comparison({
  locations,
  openLoss,
}: {
  locations: Location[]
  openLoss: (location: Location) => void
}) {
  const maxVisits = Math.max(1, ...locations.map((l) => l.metrics.visits))
  return (
    <section className="ov-panel">
      <h2>Comparație pe locații</h2>
      <div className="ov-locations">
        {locations.map((location) => {
          const m = location.metrics
          return (
            <details className="ov-location" key={location.id}>
              <summary>
                <div className="ov-location-title">
                  <strong>{location.name}</strong>
                  <small>{location.company_name ?? 'Fără firmă asociată'}</small>
                </div>
                <div className="ov-visits">
                  <span>{counted(m.visits, 'vizită', 'vizite')}</span>
                  <span className="ov-track" aria-hidden="true">
                    <i style={{ width: `${(m.visits / maxVisits) * 100}%` }} />
                  </span>
                </div>
                <div className="ov-location-value">
                  <small>Încasări</small>
                  <strong>{m.access.finance ? money(m.revenue_bani) : 'Fără acces'}</strong>
                </div>
                <div className="ov-location-value">
                  <small>Stoc</small>
                  <strong>
                    {m.access.stock && m.access.costs ? money(m.stock_value_bani) : 'Fără acces'}
                  </strong>
                </div>
                <span className="ov-expand" aria-hidden="true">
                  ⌄
                </span>
              </summary>
              <LocationDetails location={location} openLoss={() => openLoss(location)} />
            </details>
          )
        })}
      </div>
      <p className="ov-note">Deschide o locație pentru stoc pe depozit, consum și pierderi.</p>
    </section>
  )
}

export function OperationsOverview({ slug, revision, refresh }: WorkspaceProps) {
  return <OverviewPanel key={slug} slug={slug} revision={revision} refresh={refresh} />
}

function OverviewPanel({
  slug,
  revision,
  refresh,
}: Pick<WorkspaceProps, 'slug' | 'revision' | 'refresh'>) {
  const [company, setCompany] = useState('')
  const [days, setDays] = useState(7)
  const [reload, setReload] = useState(0)
  const [read, setRead] = useState<{ key: string; data?: Overview; error?: string }>()
  const [companies, setCompanies] = useState<Overview['companies']>([])
  const [lossLocation, setLossLocation] = useState<Location>()
  const [message, setMessage] = useState('')
  const key = `${slug}|${company}|${days}`
  useEffect(() => {
    const request = new AbortController()
    readOperations(slug, company, days, request.signal)
      .then((data) => {
        if (!request.signal.aborted) {
          setCompanies(data.companies)
          setRead({ key, data })
        }
      })
      .catch((error) => {
        if (!request.signal.aborted)
          setRead({ key, error: error instanceof Error ? error.message : 'Raport indisponibil.' })
      })
    return () => request.abort()
  }, [slug, company, days, key, revision, reload])
  const current = read?.key === key ? read : undefined
  const data = current?.data
  function saved() {
    setLossLocation(undefined)
    setMessage('Pierderea a fost înregistrată în fișa de stoc.')
    setReload((n) => n + 1)
    refresh()
  }
  return (
    <div className="ov-page">
      <header className="ov-heading">
        <div>
          <h2>Centralizator operațional</h2>
          <p className="ov-note">Locațiile pentru care ai acces la rapoarte.</p>
        </div>
      </header>
      <div className="ov-filters">
        <label>
          Firmă
          <select
            value={company}
            onChange={(e) => {
              setCompany(e.target.value)
              setMessage('')
            }}
          >
            <option value="">Toate firmele și locațiile</option>
            {companies.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Perioadă
          <select
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value))
              setMessage('')
            }}
          >
            <option value={1}>Astăzi</option>
            <option value={7}>Ultimele 7 zile</option>
            <option value={30}>Ultimele 30 de zile</option>
            <option value={90}>Ultimele 90 de zile</option>
          </select>
        </label>
      </div>
      {message && (
        <p className="ov-success" role="status">
          {message}
        </p>
      )}
      {!current && <p role="status">Se încarcă raportul…</p>}
      {current?.error && (
        <div role="alert">
          <p className="error">{current.error}</p>
          <button className="dv-secondary" onClick={() => setReload((n) => n + 1)}>
            Reîncearcă
          </button>
        </div>
      )}
      {data &&
        (data.locations.length ? (
          <>
            <Summary locations={data.locations} />
            <Comparison
              locations={data.locations}
              openLoss={(location) => {
                setMessage('')
                setLossLocation(location)
              }}
            />
            <PhysicalStock locations={data.locations} />
            <p className="ov-note">
              Încasările și costurile folosesc vizitele închise în perioada aleasă, după ora
              României. Consumul și pierderile folosesc data mișcării. Stocul fizic include loturile
              expirate și marfa în tranzit, evaluate la costul lotului. Stocul expirat, central și în
              tranzit este exclus din stocul disponibil pentru servire.
            </p>
          </>
        ) : (
          <p>Nu există locații accesibile pentru firma selectată.</p>
        ))}
      {lossLocation && (
        <LotLossDialog
          slug={lossLocation.slug}
          close={() => setLossLocation(undefined)}
          saved={saved}
        />
      )}
    </div>
  )
}
