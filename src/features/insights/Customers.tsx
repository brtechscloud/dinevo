import { useCallback, useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import type { WorkspaceProps } from '../../shared/workspace'
import { can } from '../../shared/permissions'
import { listCustomers } from './api'
import { CustomerDialog } from './CustomerDialog'
import { Pager, ReadState } from './Controls'
import { customerCode, dateTime, lei, type Customer } from './model'
import { useRead } from './useRead'

function Directory({ slug, revision, refresh, board }: WorkspaceProps) {
  const finance = can(board, 'finance')
  const [term, setTerm] = useState('')
  const [query, setQuery] = useState('')
  const [page, change] = useState(0)
  const [selected, select] = useState<Customer>()
  const [saved, setSaved] = useState(false)
  const read = useCallback((signal: AbortSignal) => listCustomers(slug, query, page, signal), [slug, query, page])
  const { data, error, retry } = useRead(read, revision)

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setQuery(term.trim())
    setSaved(false)
    change(0)
  }

  return <section className="dv-section dv-insights">
    <form className="dv-tools dv-customer-search" onSubmit={filter}>
      <label>Caută după nume, cod sau ultimul loc
        <input type="search" value={term} maxLength={80} onChange={event => setTerm(event.target.value)} />
      </label>
      <button className="primary" type="submit"><Search/>Caută</button>
      {query && <button className="dv-secondary" type="button" onClick={() => {
        setTerm(''); setQuery(''); change(0)
      }}>Arată toți clienții</button>}
    </form>
    <ReadState error={error} retry={retry} loading={!data} />
    {saved && <p role="status">Fișa a fost salvată.</p>}
    {data && <>
      {data.length ? <>
        <div className="dv-scroll">
          <table className="dv-table" aria-label="Clienții localului">
            <thead><tr>
              <th>Client</th><th>Ultima vizită</th><th>Vizite</th>{finance && <th>Consum achitat</th>}<th>Puncte</th>
            </tr></thead>
            <tbody>{data.map(customer => <tr key={customer.ref}>
              <td><button className="text-button" type="button" onClick={() => {
                select(customer); setSaved(false)
              }}>{customer.nickname || 'Client ' + customerCode(customer)}</button>
                {customer.nickname && <small>{customerCode(customer)}</small>}
              </td>
              <td>{dateTime(customer.last_seen)}<small>{customer.last_point}</small></td>
              <td>{customer.visits}</td>{finance && <td>{lei(customer.paid_bani)}</td>}<td>{customer.available_points}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="dv-insight-note">Deschide fișa unui client pentru istoric și preferințe. Clientul primește un punct la fiecare 10 lei cumulați din comenzile proprii la vizite închise, fără bacșiș.</p>
      </> : <p>{query ? 'Nu am găsit clienți pentru această căutare.'
        : 'Primul client care se autentifică și introduce codul de la masă va apărea aici.'}</p>}
      <Pager page={page} change={change} total={data[0]?.total_rows ?? 0} size={25} />
    </>}
    {selected && <CustomerDialog slug={slug} customer={selected} revision={revision} finance={finance}
      close={() => select(undefined)} saved={() => {
        select(undefined)
        setSaved(true)
        retry()
        refresh()
      }} />}
  </section>
}

export function Customers(props: WorkspaceProps) {
  return can(props.board, 'customers')
    ? <Directory key={props.slug} {...props} /> : <p>Nu ai acces la fișele clienților.</p>
}
