import { useEffect, useState, type FormEvent } from 'react'
import { passwordLink } from '../../shared/api/supabase'
import { Waiting } from '../../shared/ui/Feedback'
import { AuthLayout, PasswordField } from './AuthFields'
import { RecoveryExpired, resetPassword, endRecovery } from './api'
import { recoveryPaths } from './paths'
import { RequestReset } from './RequestReset'
import { useSession } from './useAccount'

export function ResetPassword() {
  const session = useSession()
  const [{ redirectTo, login }] = useState(recoveryPaths)
  const [status, setStatus] = useState<'editing' | 'saving' | 'expired' | 'done'>('editing')
  const [error, setError] = useState('')
  const busy = status === 'saving'

  useEffect(() => {
    // Supabase consumes valid fragments. Also remove errors and incomplete credentials.
    if (session !== undefined) history.replaceState(null, '', redirectTo)
  }, [session, redirectTo])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session || status !== 'editing') return
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    if (password.length < 10) return setError('Folosește cel puțin 10 caractere.')
    if (password !== form.get('confirm')) return setError('Parolele nu coincid.')
    setStatus('saving')
    setError('')
    try {
      await resetPassword(password)
      setStatus('done')
    } catch (reason) {
      if (reason instanceof RecoveryExpired) return setStatus('expired')
      setStatus('editing')
      setError(reason instanceof Error ? reason.message : 'Verifică conexiunea și încearcă din nou.')
    }
  }

  if (session === undefined) return <Waiting />
  const owner = redirectTo === '/admin'
  if (status === 'done') return <AuthLayout owner={owner}>
    <h1>Parola a fost schimbată</h1>
    <p role="status">Acum poți intra în cont cu parola nouă.</p>
    <a className="primary" href={login}>Intră în cont</a>
  </AuthLayout>
  if (status === 'expired' || passwordLink !== 'recovery' || (!session && !busy)) {
    return <AuthLayout owner={owner}>
      <RequestReset redirectTo={redirectTo} expired back={() => location.replace(login)} />
    </AuthLayout>
  }
  return <AuthLayout owner={owner}>
    <form onSubmit={submit} onChange={() => setError('')}>
      <h1>Alege o parolă nouă</h1>
      <p>Schimbi parola pentru <strong>{session?.email}</strong>.</p>
      <PasswordField mode="reset" disabled={busy} />
      <PasswordField mode="confirm" disabled={busy} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Se salvează…' : 'Salvează parola'}</button>
      <button type="button" className="back" disabled={busy}
        onClick={() => { void endRecovery().then(() => location.replace(login)) }}>Renunță</button>
    </form>
  </AuthLayout>
}
