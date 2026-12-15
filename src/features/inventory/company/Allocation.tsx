import { useState } from 'react'
import { Check, ChevronUp, Split, X } from 'lucide-react'
import { IconButton } from '../../../shared/ui/IconButton'
import { decimal, money, qty } from '../model'
import type { AllocationProps, Branch, SplitLine } from './types'
import './allocation.css'

// Keep partial input editable. Compare quantities in thousandths, never as floats.
function thousandths(text: string) {
  if (!text.trim()) return 0
  try { return Math.round(decimal(text) * 1000) }
  catch { return NaN }
}

function share(line: SplitLine, slug: string) {
  return Object.hasOwn(line.shares, slug) ? line.shares[slug] : ''
}

function net(lines: SplitLine[], slug?: string) {
  let total = 0n
  let allocated = false
  for (const line of lines) {
    const quantity = thousandths(slug ? share(line, slug) : line.quantity)
    if (quantity === 0) continue
    if (!Number.isFinite(quantity)) return money(null)
    try { total += BigInt(quantity) * BigInt(decimal(line.price, true)) }
    catch { return money(null) }
    allocated = true
  }
  return allocated ? money(Number((total + 500n) / 1000n)) : ''
}

function balanceText(remaining: number, unit: SplitLine['unit']) {
  if (!Number.isFinite(remaining)) return 'Verifică valorile introduse.'
  if (remaining === 0) return 'Repartizare completă'
  return (remaining > 0 ? 'De repartizat ' : 'În plus ') + qty(Math.abs(remaining) / 1000) + ' ' + unit
}

type Destinations = {
  locations: Branch[]
  slug: string
}

function BranchOptions({ locations, slug }: Destinations) {
  return locations.map(place => <option key={place.slug} value={place.slug}>
    {place.name}{place.slug === slug ? ' · aici' : ''}
  </option>)
}

type LineProps = Destinations & {
  line: SplitLine
  edit: (patch: Partial<SplitLine>) => void
  remove: () => void
}

function AllocationLine({ line, locations, slug, edit, remove }: LineProps) {
  const { index, name, quantity, unit, price, shares } = line
  const total = thousandths(quantity)
  const targets = locations.filter(location => thousandths(share(line, location.slug)) !== 0)
  const assigned = targets.reduce((n, location) => n + thousandths(share(line, location.slug)), 0)
  const remaining = total - assigned
  // Keep the destination while typing intermediate decimal values such as “2,”.
  const single = targets.length === 1 && (remaining === 0 || share(line, targets[0].slug) === quantity)
    ? targets[0].slug : undefined
  const [expanded, setExpanded] = useState(targets.length > 1)
  const destination = single ?? (!targets.length && !total ? Object.keys(shares)[0] ?? slug : '')
  const label = 'Linia ' + (index + 1)

  function distribute(to: string) {
    edit({ shares: { [to]: quantity } })
    setExpanded(false)
  }

  function assign(to: string, value: string) {
    const next = { ...shares }
    if (value) next[to] = value
    else delete next[to]
    edit({ shares: next })
  }

  return <section className="inv-line allocation-line" aria-label={label + ' · ' + name}>
    <div className="allocation-head">
      <strong>{label}</strong>
      <span>{net([line])}</span>
      <IconButton label={'Elimină linia ' + (index + 1)} onClick={remove}><X /></IconButton>
    </div>
    <div className="inv-invoice-columns">
      <label>Articol
        <input required value={name} onChange={event => edit({ name: event.target.value })} />
      </label>
      <label>Unitate
        <select required value={unit} onChange={event => edit({ unit: event.target.value as SplitLine['unit'] })}>
          {!unit && <option value="" disabled>Alege</option>}
          <option value="kg">kg</option><option value="l">l</option><option value="buc">buc</option>
        </select>
      </label>
      <label>Cantitate
        <input required inputMode="decimal" maxLength={10} value={quantity} onChange={event => {
          const value = event.target.value
          edit(!expanded && destination ? { quantity: value, shares: { [destination]: value } } : { quantity: value })
        }} />
      </label>
      <label>Lei/{unit || 'unitate'}
        <input required inputMode="decimal" value={price} maxLength={9}
          onChange={event => edit({ price: event.target.value })} />
      </label>
    </div>
    {locations.length > 1 && <div className="allocation-actions">
      <label>{expanded ? 'Mută toată cantitatea' : 'Destinație'}
        <select value={expanded ? '' : destination} onChange={event => distribute(event.target.value)}>
          <option disabled value="">{expanded ? 'Alege o singură locație' : 'Repartizare pe locații'}</option>
          <BranchOptions {...{ locations, slug }} />
        </select>
      </label>
      <button type="button" className="dv-secondary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? <><ChevronUp aria-hidden />Restrânge</> : <><Split aria-hidden />{single ? 'Împarte' : 'Repartizează'}</>}
      </button>
    </div>}
    {expanded && <div className="allocation-branches">
      {locations.map(place => {
        const value = share(line, place.slug)
        const here = thousandths(value)
        const rest = remaining + here
        const fill = Number.isFinite(rest) && total > 0 && rest >= 0 && rest !== here
        const action = remaining < 0 ? 'Ajustează' : 'Pune restul'
        return <div key={place.slug} className="allocation-branch">
          <label>
            <span>{place.name}<small>{net([line], place.slug)}</small></span>
            <span className="allocation-value">
              <input inputMode="decimal" maxLength={10} placeholder="0" value={value}
                aria-label={'Cantitate pentru ' + place.name + (unit ? ' în ' + unit : '')}
                aria-invalid={!Number.isFinite(here)} onChange={event => assign(place.slug, event.target.value)} />
              <span aria-hidden>{unit}</span>
            </span>
          </label>
          <button type="button" className="back" disabled={!fill}
            aria-label={action + ' la ' + place.name} onClick={() => assign(place.slug, rest ? qty(rest / 1000) : '')}>
            {action}
          </button>
        </div>
      })}
    </div>}
    {(expanded || remaining !== 0 || !total) && <p role="status" className={total > 0 && remaining === 0 ? 'inv-saved' : 'error'}>
      {total > 0 && remaining === 0 && <Check aria-hidden />}
      {total > 0 ? balanceText(remaining, unit) : 'Introdu o cantitate pozitivă.'}
    </p>}
  </section>
}

export function Allocation({ company, slug, lines, change }: AllocationProps) {
  const [allTo, setAllTo] = useState(slug)
  const locations = [...company.locations].sort((a, b) => Number(b.slug === slug) - Number(a.slug === slug))
  const totals = locations.map(place => ({ ...place, amount: net(lines, place.slug) })).filter(row => row.amount)
  return <div className="allocation">
    {locations.length > 1 && lines.length > 1 && <div className="allocation-actions">
      <label>Toate liniile la
        <select value={allTo} onChange={event => setAllTo(event.target.value)}>
          <BranchOptions {...{ locations, slug }} />
        </select>
      </label>
      <button type="button" className="dv-secondary"
        disabled={!locations.some(place => place.slug === allTo)
          || lines.every(line => share(line, allTo) === line.quantity && Object.keys(line.shares).length === 1)}
        onClick={() => change(lines.map(line => ({ ...line, shares: { [allTo]: line.quantity } })))}>
        Aplică tuturor
      </button>
    </div>}
    {lines.map(line => <AllocationLine key={line.index} {...{ line, locations, slug }}
      edit={patch => change(lines.map(row => row === line ? { ...line, ...patch } : row))}
      remove={() => change(lines.filter(row => row !== line))} />)}
    {!!totals.length && <section className="allocation-totals">
      <h3>Valoare fără TVA pe locații</h3>
      <dl>{totals.map(row => <div key={row.slug}><dt>{row.name}</dt><dd>{row.amount}</dd></div>)}</dl>
    </section>}
  </div>
}
