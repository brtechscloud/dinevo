import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { kindName, type Candidate, type Option, type Request, type Search } from './api'
import { PlacePicker } from './PlacePicker'
import { defaultEnd, defaultStart, localNow } from './time'

function Interval({ kind }: Pick<Option, 'kind'>) {
  const room = kind === 'room'
  const [now] = useState(localNow)
  const [start, setStart] = useState(() => defaultStart(now, room))
  const [end, setEnd] = useState(() => defaultEnd(start, kind))
  const type = room ? 'date' : 'datetime-local'
  const display = (value: string) => room ? value.slice(0, 10) : value

  function changeStart(value: string) {
    const next = room && value ? value + 'T15:00' : value
    if (!end || end <= next || end === defaultEnd(start, kind)) setEnd(defaultEnd(next, kind))
    setStart(next)
  }

  return <div className="booking-interval">
    <label>{room ? 'Sosire · ora 15:00' : 'De la'}
      <input type={type} name="start" min={room ? display(defaultStart(now, true)) : now}
        required value={display(start)} onChange={event => changeStart(event.target.value)}/>
    </label>
    <label>{room ? 'Plecare · ora 11:00' : 'Până la'}
      <input type={type} name="end" min={room ? display(defaultEnd(start, kind)) : start}
        required value={display(end)} onChange={event => {
          const value = event.target.value
          setEnd(room && value ? value + 'T11:00' : value)
        }}/>
    </label>
    <small>Ora Bucureștiului</small>
  </div>
}

const optionId = (option: Option) => option.kind + ':' + (option.space_id ?? '')

function Availability({ options, next }: { options: Option[], next: (search: Search) => void }) {
  const [selected, setSelected] = useState('')
  const [issue, setIssue] = useState('')
  const option = options.find(item => optionId(item) === selected) ?? options[0]
  const room = option.kind === 'room'
  const capacity = Math.min(200, option.capacity)

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const field = (name: string) => String(fields.get(name) ?? '').trim()
    const starts_at = field('start') + (room ? 'T15:00' : '')
    const ends_at = field('end') + (room ? 'T11:00' : '')
    if (starts_at < localNow()) return setIssue('Alege o dată și o oră viitoare.')
    if (ends_at <= starts_at) return setIssue('Plecarea trebuie să fie după sosire.')
    setIssue('')
    next({ option, starts_at, ends_at, guests_count: Number(field('guests')) })
  }

  return <form className="edit-form booking-form" onSubmit={send}>
    <p>Cererea nu necesită avans. Rezervarea devine valabilă după confirmarea personalului.</p>
    <fieldset>
      <label>Ce vrei să rezervi?
        <span className="select-field">
          <select value={optionId(option)} onChange={event => setSelected(event.target.value)}>
            {options.map(item => <option key={optionId(item)} value={optionId(item)}>
              {kindName[item.kind]} · {item.name}
            </option>)}
          </select>
          <ChevronDown aria-hidden="true"/>
        </span>
      </label>
      <label className="booking-party">Persoane · max. {capacity}
        <input key={optionId(option)} name="guests" type="number" inputMode="numeric"
          required min={1} max={capacity} defaultValue={Math.min(2, capacity)}/>
      </label>
      <Interval key={room ? 'room' : 'service'} kind={option.kind}/>
    </fieldset>
    {issue && <p className="error" role="alert">{issue}</p>}
    <button className="primary">Vezi locurile</button>
  </form>
}

type Props = {
  slug: string, options: Option[], sending: boolean, error: string, submit: (request: Request) => void
  clearError: () => void, uncertain: boolean
}

function localDate(value: string) {
  return value.slice(0, 10).split('-').reverse().join('.') + ', ' + value.slice(11)
}

function Summary({ search, point }: { search: Search, point?: Candidate }) {
  const { option, starts_at, ends_at, guests_count } = search
  const end = starts_at.slice(0, 10) === ends_at.slice(0, 10) ? ends_at.slice(11) : localDate(ends_at)
  return <div className="booking-status">
    <strong>{kindName[option.kind]} · {option.name}</strong>
    {point && <span>{[point.level_name, point.label].filter(Boolean).join(' · ')}</span>}
    <span>{localDate(starts_at)} – {end}</span>
    <small>{guests_count === 1 ? 'O persoană' : guests_count + ' persoane'} · Ora Bucureștiului</small>
  </div>
}

export function BookingForm({ slug, options, sending, error, submit, clearError, uncertain }: Props) {
  const [search, setSearch] = useState<Search>()
  const [step, setStep] = useState<'interval' | 'place' | 'contact'>('interval')
  const [point, setPoint] = useState<Candidate>()
  const [issue, setIssue] = useState('')
  const start = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const dialog = start.current?.closest('dialog')
    dialog?.scrollTo(0, 0)
    if (step === 'interval') {
      dialog?.querySelector('select')?.focus({ preventScroll: true })
      return
    }
    start.current?.focus({ preventScroll: true })
  }, [step])

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!search || sending) return
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '').trim()
    if (!field('name')) return setIssue('Completează numele.')
    if (field('contact').length < 3) return setIssue('Completează telefonul sau adresa de e-mail.')
    if (!uncertain && search.starts_at < localNow()) return setIssue('Alege o oră viitoare.')
    setIssue('')
    submit({
      ...search, preferred_point_id: point?.point_id, customer_name: field('name'),
      contact: field('contact'), notes: field('notes'),
    })
  }

  return <>
    <div hidden={step !== 'interval'}>
      <Availability options={options} next={values => {
        setSearch(values)
        setPoint(undefined)
        setStep('place')
      }}/>
    </div>
    <div className="booking-stage" ref={start} tabIndex={-1} hidden={step === 'interval'}>
      <button className="text-button" disabled={sending || uncertain}
        onClick={() => { clearError(); setStep(step === 'place' ? 'interval' : 'place') }}>
        <ArrowLeft/>{step === 'place' ? 'Modifică intervalul sau grupul' : 'Schimbă locul'}
      </button>
      {search && <Summary search={search} point={step === 'contact' ? point : undefined}/>}
    </div>
    {step === 'place' && search && <PlacePicker slug={slug} search={search} previous={point}
      proceed={candidate => { setPoint(candidate); setIssue(''); setStep('contact') }}/>}
    <div hidden={step !== 'contact'}>
      <form className="edit-form booking-form" onSubmit={send}>
        {!point && <p>Fără preferință. Personalul va verifica ce loc poate oferi.</p>}
        <fieldset disabled={sending}>
          <label>Nume
            <input name="name" autoComplete="name" required maxLength={80} readOnly={uncertain}/>
          </label>
          <label>Telefon sau e-mail
            <input name="contact" autoCapitalize="none" required minLength={3} maxLength={120} readOnly={uncertain}/>
          </label>
          <label>Observații (opțional)
            <textarea name="notes" rows={2} maxLength={300} readOnly={uncertain}/>
          </label>
        </fieldset>
        {(issue || error) && <p className="error" role="alert">{issue || error}</p>}
        <button className="primary" disabled={sending}>
          {sending ? 'Se trimite…' : uncertain ? 'Reîncearcă aceeași cerere' : 'Trimite cererea'}
        </button>
      </form>
    </div>
  </>
}
