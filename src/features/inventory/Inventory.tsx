import { useEffect, useState } from 'react'
import type { WorkspaceProps } from '../../shared/workspace'
import { addIngredient, overview } from './api'
import { InventoryDialog } from './Forms'
import { Invoices } from './invoices/Invoices'
import { List, sections, type Section } from './Lists'
import type { Editor, Ingredient, Overview } from './model'
import './inventory.css'

export function Inventory(props: WorkspaceProps) {
  if (props.board.role !== 'admin') return <p>Doar administratorul poate gestiona stocurile.</p>
  return <InventoryPanel key={props.slug} {...props} />
}

function InventoryPanel({ slug, revision, refresh }: WorkspaceProps) {
  const [data, setData] = useState<Overview>()
  const [section, setSection] = useState<Section>(() => location.hash.startsWith('#stoc?tab=facturi') ? 'Facturi' : 'Ingrediente')
  const [editor, edit] = useState<Editor>()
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

  async function createIngredient(name: string, unit: Ingredient['unit']) {
    await addIngredient(slug, name, unit, 0, 0)
    // The creation RPC returns void. Match the assigned ID from stock data,
    // never from the invoice. Preserve the invoice draft if reading fails.
    const latest = await overview(slug, AbortSignal.timeout(15000)).catch(() => undefined)
    const item = latest?.ingredients.find(i => i.name === name && i.unit === unit)
    if (!latest || !item) {
      refresh()
      throw new Error('Ingredientul a fost creat. Alege-l din listă după actualizare.')
    }
    // A concurrent board refresh may already have delivered newer balances.
    setData(current => !current || current.ingredients.some(i => i.id === item.id)
      ? current : { ...current, ingredients: [...current.ingredients, item] })
    return item
  }
  const ingredients = new Map(data?.ingredients.map(item => [item.id, item]))
  return <div className="dv-section inv-panel">
    <div className="dv-tools" role="group" aria-label="Secțiuni gestiune">
      {sections.map(label => <button key={label} aria-pressed={section === label}
        className={section === label ? 'primary' : 'dv-secondary'}
        onClick={() => {
          setSection(label)
          setMessage('')
          history.replaceState(null, '', label === 'Facturi' ? '#stoc?tab=facturi' : '#stoc')
        }}>{label}</button>)}
    </div>
    {error && <div className="dv-tools" role="alert">
      <span className="error">Nu am putut actualiza gestiunea.</span>
      <button className="text-button" onClick={refresh}>Reîncarcă lista</button>
    </div>}
    {message && <p className="inv-saved" role="status">{message}</p>}
    {!data && !error && <p role="status">Se încarcă gestiunea…</p>}
    {data && <div className="dv-surface dv-section">
      {section === 'Facturi'
        ? <Invoices revision={revision} slug={slug} receipts={data.invoices} ingredients={ingredients} createIngredient={createIngredient}
          saved={saved} clear={() => setMessage('')} />
        : <List section={section} data={data} ingredients={ingredients}
          edit={choice => { setMessage(''); edit(choice) }} />}
      {editor && <InventoryDialog editor={editor} slug={slug} ingredients={ingredients}
        close={() => edit(undefined)} saved={saved} />}
    </div>}
  </div>
}
