import { useEffect, useState } from 'react'
import { UserPlus } from 'lucide-react'
import type { WorkspaceProps } from '../../shared/workspace'
import { activeInvites, createInvite, revokeInvite, type StaffLinks } from './api'
import { Invite } from './Invite'
import { useAction } from './useAction'

const clock = new Intl.DateTimeFormat('ro-RO', { timeStyle: 'medium' })

export function StaffInvites({ slug, revision, refresh }: Pick<WorkspaceProps, 'slug' | 'revision' | 'refresh'>) {
  const { busy, error, run } = useAction()
  const [list, setList] = useState<StaffLinks>()
  const [readError, setReadError] = useState('')
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    activeInvites(slug, request.signal).then(result => {
      if (request.signal.aborted) return
      setList(result)
      setReadError('')
    }).catch(() => {
      if (!request.signal.aborted) setReadError('Nu am putut citi invitațiile active.')
    })
    return () => request.abort()
  }, [slug, revision, version])

  useEffect(() => {
    if (!list?.links.length) return
    const next = Math.min(...list.links.map(link => Date.parse(link.expires)))
    const timer = window.setTimeout(() => {
      setList(previous => previous && {
        ...previous, links: previous.links.filter(link => Date.parse(link.expires) > next),
      })
    }, Math.max(0, next - Date.now()))
    return () => window.clearTimeout(timer)
  }, [list])

  function generate() {
    if (!list) return
    run(() => createInvite(slug), ({ code, ...link }) => {
      // Only a freshly issued token can be shared. Reloading retains revocation access.
      setCodes(previous => ({ ...previous, [link.id]: code }))
      setSelected(link.id)
      setList({ ...list, links: [link, ...list.links] })
      setVersion(value => value + 1)
      refresh()
    })
  }

  function revoke(id: string) {
    run(() => revokeInvite(slug, id), () => {
      setList(previous => previous && { ...previous, links: previous.links.filter(link => link.id !== id) })
      setVersion(value => value + 1)
      refresh()
    })
  }

  return <section className="dv-surface team-add">
    <div className="dv-tools">
      <div>
        <h2>Invită un ospătar</h2>
        {list && <p>{list.name} · O singură utilizare · 15 minute</p>}
      </div>
      <button type="button" className="primary" disabled={!list || busy} onClick={generate}>
        <UserPlus aria-hidden /> Creează invitație
      </button>
    </div>
    {readError && <p role="alert" className="error">{readError}{' '}
      <button type="button" className="text-button" onClick={() => setVersion(value => value + 1)}>Reîncarcă</button>
    </p>}
    {error && <p className="error" role="alert">{error}</p>}
    {list?.links.map(({ id, expires }) => <div key={id} className="team-link">
      <div className="dv-tools">
        <strong>Invitație · {id.slice(0, 6)}</strong>
        <span>Expiră la {clock.format(new Date(expires))}</span>
        {codes[id] && selected !== id &&
          <button type="button" className="text-button" onClick={() => setSelected(id)}>Arată linkul</button>}
        <button type="button" className="text-button" disabled={busy} onClick={() => revoke(id)}
          aria-label={'Revocă invitația ' + id.slice(0, 6)}>Revocă</button>
      </div>
      {codes[id] && selected === id && <Invite code={codes[id]} venue={list.name} />}
    </div>)}
  </section>
}
