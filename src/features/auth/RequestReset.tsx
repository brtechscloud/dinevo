import { useState, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { EmailField } from './AuthFields'
import { requestPasswordReset } from './api'

type Props = {
  redirectTo: string
  initialEmail?: string
  expired?: boolean
  back: (email: string) => void
}

export function RequestReset({ redirectTo, initialEmail = '', expired, back }: Props) {
  const [email, setEmail] = useState(initialEmail)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await requestPasswordReset(email.trim(), redirectTo)
      setSent(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Verifică conexiunea și încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    {sent ? <>
      <h1>Verifică e-mailul</h1>
      <p role="status">Dacă există un cont pentru <strong>{email.trim()}</strong>, vei primi un link pentru resetarea parolei. Verifică și dosarul Spam.</p>
      <button type="button" className="text-button" onClick={() => setSent(false)}>Cere alt link</button>
    </> : <form onSubmit={submit}>
      <h1>{expired ? 'Linkul nu mai este valabil' : 'Am uitat parola'}</h1>
      <p>{expired ? 'Pentru resetarea parolei, cere un link nou. Pentru confirmarea contului, revino la autentificare.'
        : 'Introdu adresa contului tău pentru a primi un link de resetare.'}</p>
      <EmailField autoFocus email={email} disabled={busy} change={value => { setEmail(value); setError('') }} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Se trimite…' : 'Trimite linkul'}</button>
    </form>}
    <button className="back" type="button" disabled={busy} onClick={() => back(email.trim())}>
      <ArrowLeft />Înapoi la autentificare
    </button>
  </>
}
