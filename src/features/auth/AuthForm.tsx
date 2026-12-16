import { useState, type FormEvent } from 'react'
import { LogOut } from 'lucide-react'
import { authenticate, ConfirmationRequired, createMenu, resendConfirmation } from './api'
import { AuthLayout, EmailField, PasswordField } from './AuthFields'
import { RequestReset } from './RequestReset'

type Setup = {
  initialName: string
  created: (slug: string) => void
  logout: () => void
}

export function AuthForm({ setup, clientPath }: { setup?: Setup, clientPath?: string }) {
  const [mode, setMode] = useState<'signup' | 'login' | 'forgot'>(() =>
    setup || (!clientPath && !new URLSearchParams(location.search).has('login')) ? 'signup' : 'login')
  const signup = mode === 'signup'
  const [address, setAddress] = useState('')
  const needsVenue = signup && !clientPath
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [unconfirmed, setUnconfirmed] = useState('')
  const redirectTo = clientPath ?? '/admin'

  function clearFeedback() {
    setUnconfirmed('')
    setError('')
    setNotice('')
  }

  async function resend() {
    if (!unconfirmed || busy) return
    setBusy(true)
    setNotice('')
    setError('')
    try {
      await resendConfirmation(unconfirmed, redirectTo)
      setUnconfirmed('')
      setNotice('Am solicitat un link nou. Verifică e-mailul pentru confirmare.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nu am putut cere un nou link.')
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const email = String(form.get('email') ?? '').trim()
    clearFeedback()
    if (needsVenue && !name) {
      setError('Introdu numele localului.')
      return
    }

    setBusy(true)
    try {
      if (setup) {
        setup.created(await createMenu(name))
        return
      }
      const password = String(form.get('password'))
      const registration = signup
        ? { redirectTo, initialName: needsVenue ? name : undefined }
        : undefined
      const result = await authenticate(email, password, registration)
      if (result === 'confirm-email') {
        setUnconfirmed(email)
        setNotice('Verifică e-mailul pentru confirmare, apoi intră în cont.')
        setMode('login')
      }
    } catch (reason) {
      if (reason instanceof ConfirmationRequired) setUnconfirmed(email)
      setError(reason instanceof Error ? reason.message : 'Conexiunea a fost întreruptă. Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'forgot') return <AuthLayout owner={!clientPath}>
    <RequestReset redirectTo={location.pathname.startsWith('/admin/') ? '/admin' : redirectTo}
      initialEmail={address} back={email => { setAddress(email); setMode('login') }} />
  </AuthLayout>

  return <AuthLayout owner={!clientPath}>
    <form onSubmit={submit}>
      <h1>{setup ? 'Adaugă localul' : signup ? 'Creează un cont' : 'Intră în cont'}</h1>
      <p>{clientPath
        ? clientPath.startsWith('/m/') ? 'Revii la masa ta după autentificare.' : 'Acces pentru administratori, echipă și clienți.'
        : signup ? 'Începi cu meniul Miez. Îl poți modifica după ce intri în cont.' : 'Administrează meniul localului tău.'}</p>
      {needsVenue && <label>Numele localului
        <input name="name" autoComplete="organization" required maxLength={80}
          defaultValue={setup?.initialName} placeholder="Cafeneaua mea" />
      </label>}
      {!setup && <>
        <EmailField email={address} disabled={busy} autoFocus={!!address}
          change={value => { setAddress(value); clearFeedback() }} />
        <PasswordField key={mode} mode={mode} disabled={busy}
          forgot={signup ? undefined : () => { clearFeedback(); setMode('forgot') }} />
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {unconfirmed && <button className="text-button" type="button" disabled={busy} onClick={resend}>
        Retrimite confirmarea
      </button>}
      <button className="primary" disabled={busy}>
        {busy ? 'Se verifică…' : setup ? 'Creează meniul' : signup ? 'Creează contul' : 'Intră în cont'}
      </button>
      {setup
        ? <button type="button" className="back" onClick={setup.logout} disabled={busy}><LogOut/> Ieși din cont</button>
        : <div className="switch">
          {signup ? 'Ai deja cont?' : 'Prima vizită?'}{' '}
          <button type="button" className="text-button" disabled={busy}
            onClick={() => { clearFeedback(); setMode(signup ? 'login' : 'signup') }}>
            {signup ? 'Intră în cont' : 'Creează un cont'}
          </button>
        </div>}
      <div className="auth-links">
        <a className="back" href={clientPath?.startsWith('/m/') ? clientPath : '/m/miez'}>
          {clientPath?.startsWith('/m/') ? 'Înapoi la meniu' : 'Meniu demonstrativ'}
        </a>
        {clientPath
          ? <a className="back" href="/admin">Creează un local</a>
          : <a className="back" href="/servire">Spațiul echipei</a>}
      </div>
    </form>
  </AuthLayout>
}
