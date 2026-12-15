import { useState, type FormEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { kindName, type Option, type Request } from './api'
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

type Props = {
  options: Option[], sending: boolean, error: string, submit: (request: Request) => void
}

const optionId = (option: Option) => option.kind + ':' + (option.space_id ?? '')

export function BookingForm({ options, sending, error, submit }: Props) {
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
    if (!field('name')) return setIssue('Completează numele.')
    if (field('contact').length < 3) return setIssue('Completează telefonul sau adresa de e-mail.')
    setIssue('')
    submit({
      option, starts_at, ends_at, guests_count: Number(field('guests')),
      customer_name: field('name'), contact: field('contact'), notes: field('notes'),
    })
  }

  return <form className="edit-form booking-form" onSubmit={send}>
    <p>Cererea nu necesită avans. Rezervarea devine valabilă după confirmarea personalului.</p>
    <fieldset disabled={sending}>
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
      <label>Nume
        <input name="name" autoComplete="name" required maxLength={80}/>
      </label>
      <label>Telefon sau e-mail
        <input name="contact" autoCapitalize="none" required minLength={3} maxLength={120}/>
      </label>
      <label>Observații (opțional)
        <textarea name="notes" rows={2} maxLength={300}/>
      </label>
    </fieldset>
    {(issue || error) && <p className="error" role="alert">{issue || error}</p>}
    <button className="primary" disabled={sending}>{sending ? 'Se trimite…' : 'Trimite cererea'}</button>
  </form>
}
