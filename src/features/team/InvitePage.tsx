import { useEffect, useState } from 'react'
import { logout, SessionGate, useSession } from '../auth'
import { Brand } from '../../shared/ui/Brand'
import { Problem, Waiting } from '../../shared/ui/Feedback'
import serviceArt from '../../../brand/assets/servire.svg'
import { roleLabels } from '../../shared/permissions'
import { previewInvite, type InviteInfo } from './api'
import { AcceptInvite } from './JoinTeam'
import { useAction } from './useAction'

// A confirmation e-mail can open /servire in a second tab without the fragment.
const storageKey = 'dinevo.pending-invite'

export function pendingInvite(): string | null {
  try {
    const saved = localStorage.getItem(storageKey)
    if (!saved) return null
    const [code, expiry] = saved.split('.')
    if (/^[a-f0-9]{32}$/i.test(code) && Number(expiry) > Date.now()) return code
    localStorage.removeItem(storageKey)
  } catch { /* The original link still works without local storage. */ }
  return null
}

function forget(code: string) {
  try {
    if (pendingInvite() === code) localStorage.removeItem(storageKey)
  } catch { /* Storage may be disabled. */ }
}

export function InvitePage({ code }: { code: string }) {
  const session = useSession()
  const action = useAction()
  const [info, setInfo] = useState<InviteInfo | null>()
  const [signingIn, setSigningIn] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let timer: number | undefined
    function expire() {
      forget(code)
      setInfo(null)
    }
    previewInvite(code, signal).then(invite => {
      if (signal.aborted) return
      setError('')
      if (!invite) return expire()
      setInfo(invite)
      timer = window.setTimeout(expire, Math.max(0, Date.parse(invite.expires) - Date.now()))
    }).catch(() => {
      if (!signal.aborted) setError('Nu am putut verifica invitația.')
    })
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [code, session?.id])

  function signIn() {
    if (!info) return
    try {
      localStorage.setItem(storageKey, code + '.' + Date.parse(info.expires))
    } catch { /* Keep the token in the current URL fragment. */ }
    setSigningIn(true)
  }

  function dismiss() {
    forget(code)
    history.replaceState(null, '', '/servire')
    location.reload()
  }

  if (error) return <Problem message={error} />
  if (info === undefined || session === undefined) return <Waiting />
  if (info && !session && signingIn) return <SessionGate>{() => <Waiting />}</SessionGate>

  return <main className="account dv">
    <div className="auth-layout">
      <div className="auth-image" aria-hidden>
        <p>Tot restaurantul,<br />cap la cap.</p>
        <img src={serviceArt} alt="" />
      </div>
      <div className="auth-form">
        <Brand />
        <h1>Invitație în echipă</h1>
        {!info ? <p role="status">Invitația nu mai este valabilă. Cere un link nou administratorului.</p>
          : <>
            <p>Expiră la {new Date(info.expires).toLocaleTimeString('ro-RO')} · O singură utilizare</p>
            {session ? <>
              <p>Cont conectat · {session.email}</p>
              <AcceptInvite key={session.id} info={info} code={code} action={action} joined={slug => {
                forget(code)
                location.replace('/servire/' + encodeURIComponent(slug))
              }} />
              <button type="button" className="text-button" disabled={action.busy}
                onClick={() => action.run(logout, signIn)}>Folosește alt cont</button>
            </> : <>
              <p><strong>{info.name}</strong> te invită în echipă ca {roleLabels[info.staff_role].toLocaleLowerCase('ro-RO')}.</p>
              <button type="button" className="primary" onClick={signIn}>Intră în cont sau înscrie-te</button>
            </>}
          </>}
        <button type="button" className="back" disabled={action.busy} onClick={dismiss}>
          {info ? 'Renunță' : 'Înapoi la cont'}
        </button>
      </div>
    </div>
  </main>
}
