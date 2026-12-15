import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LogOut } from 'lucide-react'
import { Brand } from '../../shared/ui/Brand'
import { IconButton } from '../../shared/ui/IconButton'
import { authenticate, createMenu } from './api'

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

export function AuthForm({ setup }: { setup?: Setup }) {
  const [signup, setSignup] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function switchMode() {
    setSignup(!signup)
    setError('')
    setNotice('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    setError('')
    setNotice('')
    if (signup && !name) {
      setError('Introdu numele localului.')
      return
    }

    setBusy(true)
    try {
      if (setup) {
        setup.created(await createMenu(name))
        return
      }
      const email = String(form.get('email')).trim()
      const password = String(form.get('password'))
      const result = await authenticate(email, password, signup ? name : undefined)
      if (result === 'confirm-email') {
        setNotice('Verifică e-mailul pentru confirmare, apoi intră în cont.')
        setSignup(false)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Conexiunea a fost întreruptă. Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="account">
    <a className="back" href="/">Înapoi la meniu</a>
    <div className="auth-layout">
      <div className="auth-image" aria-hidden="true"><div className="photo" /></div>
      <form className="auth-form" onSubmit={submit}>
        <Brand name="QR Menu" />
        <h1>{setup ? 'Primul meniu' : signup ? 'Creează un cont' : 'Intră în cont'}</h1>
        <p>{signup ? 'Meniul inițial este o copie a meniului Miez.' : 'Administrează meniul localului tău.'}</p>
        {signup && <label>Numele localului
          <input name="name" autoComplete="organization" required maxLength={80}
            defaultValue={setup?.initialName} placeholder="Cafeneaua mea" />
        </label>}
        {!setup && <>
          <label>E-mail
            <input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="nume@exemplu.ro" />
          </label>
          <PasswordField key={signup ? 'signup' : 'login'} signup={signup}/>
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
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
      </form>
    </div>
  </main>
}
