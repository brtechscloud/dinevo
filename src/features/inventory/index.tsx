import { useEffect, useState } from 'react'
import type { WorkspaceProps } from '../../shared/workspace'
import { overview } from './api'
import { InventoryDialog } from './Forms'
import { InvoiceDialog } from './invoices/InvoiceDialog'
import { List, sections, type Section } from './Lists'
import type { Editor, Overview } from './model'
import './inventory.css'

export function Inventory(props: WorkspaceProps) {
  if (props.board.role !== 'admin') return <p>Doar administratorul poate gestiona stocurile.</p>
  return <InventoryPanel key={props.slug} {...props} />
}

function InventoryPanel({ slug, revision, refresh }: WorkspaceProps) {
  const [data, setData] = useState<Overview>()
  const [section, setSection] = useState<Section>('Ingrediente')
  const [editor, edit] = useState<Editor | { kind: 'invoice' }>()
  const [error, setError] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const request = new AbortController()
    overview(slug, request.signal).then(result => {
      if (request.signal.aborted) return
      setData(result)
      setError(false)
    }).catch(() => { if (!request.signal.aborted) setError(true) })
    return () => request.abort()
  }, [slug, revision])

  function saved(text: string) {
    edit(undefined)
    setMessage(text)
    refresh()
  }
  const ingredients = new Map(data?.ingredients.map(item => [item.id, item]))
  return <div className="dv-section inv-panel">
    <div className="dv-tools" role="group" aria-label="Secțiuni gestiune">
      {sections.map(label => <button key={label} aria-pressed={section === label}
        className={section === label ? 'primary' : 'dv-secondary'}
        onClick={() => { setSection(label); setMessage('') }}>{label}</button>)}
    </div>
    {error && <div className="dv-tools" role="alert">
      <span className="error">Nu am putut actualiza gestiunea.</span>
      <button className="text-button" onClick={refresh}>Reîncarcă lista</button>
    </div>}
    {message && <p className="inv-saved" role="status">{message}</p>}
    {!data && !error && <p role="status">Se încarcă gestiunea…</p>}
    {data && <div className="dv-surface dv-section">
      <List section={section} data={data} ingredients={ingredients}
        edit={choice => { setMessage(''); edit(choice) }} />
      {editor?.kind === 'invoice'
        ? <InvoiceDialog slug={slug} ingredients={ingredients} close={() => edit(undefined)} saved={saved} />
        : editor && <InventoryDialog editor={editor} slug={slug} ingredients={ingredients}
          close={() => edit(undefined)} saved={saved} />}
    </div>}
  </div>
}
