import { useRef, useState } from 'react'
import { Check, Copy, UserPlus } from 'lucide-react'

export function Invite({ code, generate }: { code: string, generate: () => void }) {
  const field = useRef<HTMLElement>(null)
  const [status, setStatus] = useState<'copied' | 'selected'>()

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setStatus('copied')
    } catch {
      const selection = window.getSelection()
      if (!field.current || !selection) return
      selection.selectAllChildren(field.current)
      setStatus('selected')
    }
  }

  if (!code) return <button type="button" className="primary" onClick={generate}>
    <UserPlus/>Generează cod
  </button>

  return <div className="team-invite">
    <p>Cod de invitație · O utilizare · 15 minute</p>
    <code ref={field} aria-label="Cod de invitație">{code}</code>
    <button className="primary" type="button" onClick={copy} aria-live="polite">
      {status === 'copied' ? <Check/> : <Copy/>}
      {status === 'copied' ? 'Cod copiat' : status === 'selected' ? 'Cod selectat' : 'Copiază codul'}
    </button>
    <button className="text-button" type="button" onClick={() => {
      setStatus(undefined)
      generate()
    }}>Generează alt cod</button>
  </div>
}
