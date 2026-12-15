import { useEffect } from 'react'
import { Check } from 'lucide-react'
import appIcon from '../../../brand/assets/icoana.svg'
import { Brand } from './Brand'

export function Waiting() {
  return <main className="message dv" role="status"><img src={appIcon} alt="" width="48" />Se încarcă…</main>
}

export function Problem({ message, retry }: { message: string, retry?: () => void }) {
  return <main className="message dv">
    <Brand />
    <p role="alert">{message}</p>
    <button className="primary" onClick={retry ?? (() => location.reload())}>Reîncearcă</button>
    <a href="/">Meniul demonstrativ</a>
  </main>
}

export function Notice({ message, dismiss }: { message: string, dismiss: () => void }) {
  useEffect(() => {
    const handle = window.setTimeout(dismiss, 4000)
    return () => window.clearTimeout(handle)
  }, [message, dismiss])
  return <div className="notice" role="status"><Check />{message}</div>
}
