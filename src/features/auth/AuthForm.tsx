import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LogOut } from 'lucide-react'
import { Brand } from '../../shared/ui/Brand'
import { IconButton } from '../../shared/ui/IconButton'
import { authenticate, ConfirmationRequired, createMenu, resendConfirmation } from './api'
import serviceArt from '../../../brand/assets/servire.svg'
import kitchenArt from '../../../brand/assets/bucatarie.svg'

type Setup = {
  initialName: string
  created: (slug: string) => void
  logout: () => void
}

function PasswordField({ signup }: { signup: boolean }) {
  const [visible, setVisible] = useState(false)
  return <div className="password-field">
    <label htmlFor="password">Parolă</label>
    <span className="password">
      <input id="password" name="password" type={visible ? 'text' : 'password'} required
        minLength={signup ? 10 : 1} autoComplete={signup ? 'new-password' : 'current-password'}
        placeholder={signup ? 'Cel puțin 10 caractere' : 'Parola contului'} />
      <IconButton label={visible ? 'Ascunde parola' : 'Arată parola'} onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff/> : <Eye/>}
      </IconButton>
    </span>
  </div>
}

export function AuthForm({ setup, clientPath }: { setup?: Setup, clientPath?: string }) {
  const [signup, setSignup] = useState(!clientPath)
  const needsVenue = signup && !clientPath
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [unconfirmed, setUnconfirmed] = useState('')
  const redirectTo = clientPath ?? '/admin'

  function switchMode() {
    setSignup(!signup)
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
    setUnconfirmed('')
    setError('')
    setNotice('')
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
        setSignup(false)
      }
    } catch (reason) {
      if (reason instanceof ConfirmationRequired) setUnconfirmed(email)
      setError(reason instanceof Error ? reason.message : 'Conexiunea a fost întreruptă. Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="account dv">
    <div className="auth-layout">
      <div className="auth-image" aria-hidden="true">
        <p>Tot restaurantul,<br />cap la cap.</p>
        <img src={clientPath ? serviceArt : kitchenArt} alt="" />
      </div>
      <form className="auth-form" onSubmit={submit}>
        <Brand />
        <h1>{setup ? 'Adaugă localul' : signup ? 'Creează un cont' : 'Intră în cont'}</h1>
        <p>{clientPath
          ? clientPath.startsWith('/m/') ? 'Revii la masa ta după autentificare.' : 'Acces pentru administratori, echipă și clienți.'
          : signup ? 'Începi cu meniul Miez. Îl poți modifica după ce intri în cont.' : 'Administrează meniul localului tău.'}</p>
        {needsVenue && <label>Numele localului
          <input name="name" autoComplete="organization" required maxLength={80}
            defaultValue={setup?.initialName} placeholder="Cafeneaua mea" />
        </label>}
        {!setup && <>
          <label>E-mail
            <input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="nume@exemplu.ro"
              onChange={() => { setUnconfirmed(''); setError(''); setNotice('') }} />
          </label>
          <PasswordField key={signup ? 'signup' : 'login'} signup={signup}/>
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
            <button type="button" className="text-button" disabled={busy} onClick={switchMode}>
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
    </div>
  </main>
}
