import { useRef, useState } from 'react'
import { Copy, Mail, MessageCircle, Send, Share2 } from 'lucide-react'

export function Invite({ code, venue }: { code: string, venue: string }) {
  const [message, setMessage] = useState('')
  const linkField = useRef<HTMLInputElement>(null)
  const codeField = useRef<HTMLInputElement>(null)
  const url = new URL('/servire#invitatie=' + code, location.origin).href
  const title = 'Invitație în echipă · ' + venue
  const text = `Te invit în echipa ${venue}, ca ospătar. Deschide invitația și confirmă din contul tău.`
  const body = encodeURIComponent(text + '\n' + url)
  const native = typeof navigator.share === 'function'

  async function copy(field: HTMLInputElement | null, notice: string) {
    if (!field) return
    try {
      await navigator.clipboard.writeText(field.value)
      setMessage(notice)
    } catch {
      field.focus()
      field.select()
      setMessage('Text selectat. Folosește comanda Copiază.')
    }
  }

  async function share() {
    setMessage('')
    try {
      await navigator.share({ title, text, url })
    } catch (reason) {
      if (reason instanceof Error && reason.name === 'AbortError') return
      setMessage('Alege o aplicație de mai jos sau copiază linkul.')
    }
  }

  return <div className="team-invite">
    <div className="invite-field">
      <input ref={linkField} readOnly aria-label="Link de invitație" value={url} onFocus={e => e.target.select()} />
      <button className="dv-secondary" type="button" onClick={() => copy(linkField.current, 'Link copiat.')}>
        <Copy aria-hidden /> Copiază linkul
      </button>
    </div>
    <div className="dv-tools invite-channels">
      {native && <button className="dv-secondary" type="button" onClick={share}>
        <Share2 aria-hidden /> Distribuie
      </button>}
      <a href={'https://wa.me/?text=' + body} target="_blank" rel="noreferrer"><MessageCircle aria-hidden />WhatsApp</a>
      <a href={'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text)}
        target="_blank" rel="noreferrer"><Send aria-hidden />Telegram</a>
      <a href={'mailto:?subject=' + encodeURIComponent(title.replace(/[\r\n]/g, ' ')) + '&body=' + body}>
        <Mail aria-hidden />E-mail
      </a>
    </div>
    <details>
      <summary>Cod pentru înscriere manuală</summary>
      <div className="invite-field">
        <input ref={codeField} readOnly aria-label="Cod de invitație" value={code} onFocus={e => e.target.select()} />
        <button className="dv-secondary" type="button" onClick={() => copy(codeField.current, 'Cod copiat.')}>
          <Copy aria-hidden /> Copiază codul
        </button>
      </div>
    </details>
    {message && <p role="status">{message}</p>}
  </div>
}
