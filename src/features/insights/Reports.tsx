import { useCallback, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { WorkspaceProps } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import { venueReport } from './api'
import { ReadState } from './Controls'
import { duration, lei, profitability } from './model'
import { useRead } from './useRead'

type Report = Awaited<ReturnType<typeof venueReport>>

function Summary({ report, finance, costs }: { report: Report, finance: boolean, costs: boolean }) {
  const { missing, margin } = profitability(report.products)
  return <>
    <dl className="dv-insight-totals">
      {finance && <>
        <div><dt>Încasări fără bacșiș</dt><dd>{lei(report.paid)}</dd></div>
        <div><dt>Bacșiș</dt><dd>{lei(report.tips)}</dd></div>
        <div><dt>Bon mediu pe vizită</dt><dd>{lei(report.paid === null ? null : Math.round(report.paid / report.visits))}</dd></div>
      </>}
      {finance && costs && <div><dt>{missing ? 'Marjă parțială' : 'Marjă după ingrediente'}</dt><dd>{lei(margin)}</dd></div>}
      <div><dt>Vizite închise</dt><dd>{report.visits}</dd></div>
      <div><dt>Persoane</dt><dd>{report.guests}</dd></div>
      <div><dt>Durata medie a vizitei</dt><dd>{duration(report.duration)}</dd></div>
    </dl>
    {finance && costs && missing > 0 && <p className="dv-insight-note">Porții fără cost înregistrat la comandă · {missing}. Marja include doar porțiile cu cost cunoscut.</p>}
  </>
}

function ProductReport({ products, finance, costs }: Pick<Report, 'products'> & { finance: boolean, costs: boolean }) {
  if (!products.length) return <p>Vizitele închise nu au produse comandate.</p>
  const largest = Math.max(1, ...products.map(item => item.revenue ?? 0))
  return <section className="dv-section">
    <h2>Vânzări pe produs</h2>
    <div className="dv-scroll">
      <table className="dv-table dv-insight-figures">
        <thead><tr>
          <th>Produs</th><th>Porții</th>{finance && <th>Vânzări</th>}
          {costs && <th>Ingrediente</th>}{finance && costs && <th>Marjă</th>}<th>Preparare medie</th>
        </tr></thead>
        <tbody>{products.map(item => <tr key={item.name}>
          <th scope="row">{item.name}
            {finance && item.revenue !== null && <span className="dv-sales-track" aria-hidden="true">
              <span style={{ width: item.revenue / largest * 100 + '%' }} />
            </span>}
          </th>
          <td>{item.quantity}</td>{finance && <td>{lei(item.revenue)}</td>}
          {costs && <td>{lei(item.cost)}{!!item.missing && <small>Fără cost · {item.missing}</small>}</td>}
          {finance && costs && <td>{lei(item.margin)}</td>}<td>{duration(item.preparation)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="dv-insight-note">Produsele sunt grupate după numele de la comandă. {finance && costs && 'Marja este diferența dintre vânzări și costul ingredientelor. '}Prepararea se măsoară de la intrarea în pregătire până când produsul este marcat ca gata.</p>
  </section>
}

function StaffReport({ staff, finance }: Pick<Report, 'staff'> & { finance: boolean }) {
  return <section className="dv-section">
    <h2>Servire pe angajat</h2>
    <div className="dv-scroll">
      <table className="dv-table dv-insight-figures">
        <thead><tr>
          <th>Responsabil</th><th>Vizite</th><th>Persoane</th><th>Durată medie</th>{finance && <><th>Încasări</th><th>Bacșiș</th></>}
        </tr></thead>
        <tbody>{staff.map((row, index) => <tr key={row.name + index}>
          <th scope="row">{row.name}</th><td>{row.visits}</td><td>{row.guests}</td>
          <td>{duration(row.duration)}</td>{finance && <><td>{lei(row.paid)}</td><td>{lei(row.tips)}</td></>}
        </tr>)}</tbody>
      </table>
    </div>
    <p className="dv-insight-note">Fiecare vizită revine persoanei alocate la închidere. Durata acoperă tot intervalul de la deschidere la închidere.</p>
  </section>
}

function Overview({ slug, revision, board }: WorkspaceProps) {
  const finance = can(board, 'finance')
  const costs = can(board, 'costs')
  const [days, setDays] = useState(7)
  const read = useCallback((signal: AbortSignal) => venueReport(slug, days, signal), [slug, days])
  const { data, error, retry } = useRead(read, revision)
  return <section className="dv-section dv-insights">
    <div className="dv-tools">
      <label>Perioadă
        <span className="select-field">
          <select value={days} onChange={event => setDays(Number(event.target.value))}>
            <option value={1}>Astăzi</option>
            {[7, 30, 90].map(count => <option key={count} value={count}>Ultimele {count} zile</option>)}
          </select>
          <ChevronDown aria-hidden="true" />
        </span>
      </label>
      <p className="dv-insight-note">Vizite închise până acum, după ora României.</p>
    </div>
    <ReadState error={error} retry={retry} loading={!data} />
    {data && (data.visits ? <>
      <Summary report={data} finance={finance} costs={costs} />
      <ProductReport products={data.products} finance={finance} costs={costs} />
      <StaffReport staff={data.staff} finance={finance} />
    </> : <p>Nu ai vizite închise în perioada aleasă.</p>)}
  </section>
}

export function Reports(props: WorkspaceProps) {
  return can(props.board, 'reports')
    ? <Overview key={props.slug} {...props} /> : <p>Nu ai acces la rapoartele localului.</p>
}
