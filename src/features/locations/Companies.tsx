import { useState, type FormEvent } from 'react'
import { Pencil, Plus } from 'lucide-react'
import type { Venue } from '../../shared/workspace'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import { ReloadCompanies, saveCompany, type Company } from './api'

type Props = {
  companies: Company[]
  venues: Venue[]
  assigned: Map<string, Company>
  reload: () => void
}

type EditorProps = Omit<Props, 'companies'> & { company?: Company, close: () => void }

function CompanyEditor({ company, venues, assigned, close, reload }: EditorProps) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<Error>()
  const stale = error instanceof ReloadCompanies
  const available = venues.some(venue => !assigned.has(venue.slug))
  const locked = !company && !available
  const disabled = saving || stale || locked

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    const data = new FormData(event.currentTarget)
    setSaving(true)
    setError(undefined)
    try {
      await saveCompany(company, data)
      reload()
    } catch (reason) {
      setError(reason instanceof Error ? reason : new ReloadCompanies('Salvarea nu a fost confirmată.'))
      setSaving(false)
    }
  }

  return <Dialog close={() => !saving && close()}>
    <h2 id="dialog-title">{company ? 'Editează firma' : 'Adaugă firmă'}</h2>
    <form className="edit-form" onSubmit={submit}>
      <label>Denumirea completă a firmei
        <input name="name" required maxLength={100} defaultValue={company?.name} disabled={disabled} />
      </label>
      <label>CIF
        <input name="cif" required maxLength={14} defaultValue={company?.cif} readOnly={!!company}
          autoCapitalize="characters" spellCheck={false} disabled={disabled} />
        <small>{company ? 'CIF-ul rămâne fix după salvare.' : 'Poți include prefixul RO.'}</small>
      </label>
      <fieldset className="company-venues" disabled={disabled}>
        <legend>Puncte de lucru</legend>
        <p>{locked ? 'Toate locațiile sunt asociate. Adaugă o locație sau eliberează una de la o firmă cu mai multe puncte de lucru.'
          : 'Selectează cel puțin o locație. O locație poate aparține unei singure firme.'}</p>
        {venues.map(venue => {
          const owner = assigned.get(venue.slug)
          const other = owner?.cif === company?.cif ? undefined : owner
          return <label key={venue.slug}>
            <input type="checkbox" name="venues" value={venue.slug}
              defaultChecked={company?.locations.includes(venue.slug) ?? false} disabled={!!other} />
            <span>{venue.name}
              {venue.address && <small>{venue.address}</small>}
              {other && <small>Asociată cu {other.name} · CIF {other.cif}</small>}
            </span>
          </label>
        })}
      </fieldset>
      {error && <p className="error" role="alert">{error.message}</p>}
      {stale ? <button className="primary" type="button" onClick={reload}>Reîncarcă firmele</button>
        : locked ? <button className="dv-secondary" type="button" onClick={close}>Înapoi la locații</button>
        : <button className="primary" disabled={saving}>
          {saving ? 'Se salvează…' : company ? 'Salvează modificările' : 'Adaugă firma'}
        </button>}
    </form>
  </Dialog>
}

export function Companies({ companies, venues, assigned, reload }: Props) {
  const [edit, setEdit] = useState<Company | 'new'>()
  return <section className="companies" aria-labelledby="companies-title">
    <div className="location-tools">
      <h2 id="companies-title">Firme <span>{companies.length}</span></h2>
      <button className="dv-secondary" onClick={() => setEdit('new')}><Plus />Adaugă firmă</button>
    </div>
    {companies.length ? <ul className="location-list">
      {companies.map(company => <li className="company-row" key={company.cif}>
        <div>
          <strong>{company.name}</strong>
          <p>CIF {company.cif} · {company.locations.length === 1 ? '1 punct de lucru'
            : company.locations.length + ' puncte de lucru'}</p>
        </div>
        <IconButton label={'Editează firma ' + company.name} onClick={() => setEdit(company)}><Pencil /></IconButton>
      </li>)}
    </ul> : <p>Adaugă prima firmă și alege punctele de lucru.</p>}
    {edit && <CompanyEditor company={edit === 'new' ? undefined : edit} venues={venues} assigned={assigned}
      close={() => setEdit(undefined)} reload={() => { setEdit(undefined); reload() }} />}
  </section>
}
