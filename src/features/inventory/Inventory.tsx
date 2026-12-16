import { useEffect, useState } from 'react'
import { can, canAny } from '../../shared/permissions'
import type { WorkspaceProps } from '../../shared/workspace'
import { Procurement } from '../procurement'
import { LossDialog } from '../overview'
import { addIngredient, overview } from './api'
import { InventoryDialog } from './Forms'
import { Invoices } from './invoices/Invoices'
import { List, sections, type InventoryAccess, type Section } from './Lists'
import type { Editor, Ingredient, Overview } from './model'
import './inventory.css'

export function Inventory(props: WorkspaceProps) {
  if (!canAny(props.board, ['stock', 'receive', 'supply'])) return <p>Nu ai acces la gestiune în această locație.</p>
  return <InventoryPanel key={props.slug + ':' + [...props.board.permissions].sort().join(',')} {...props} />
}

function InventoryPanel(props: WorkspaceProps) {
  const { slug, revision, refresh, board } = props
  const access: InventoryAccess = {
    stock: can(board, 'stock'),
    receive: can(board, 'receive'),
    supply: can(board, 'supply'),
    costs: can(board, 'costs'),
    finance: can(board, 'finance'),
  }
  const availableSections = sections.filter(label =>
    label === 'Facturi' ? access.receive :
      label === 'Aprovizionare' ? access.supply || access.receive : access.stock)
  const initialSection = () => location.hash.startsWith('#stoc?tab=facturi') && access.receive
    ? 'Facturi' : availableSections[0]
  const [data, setData] = useState<Overview>()
  const [selected, setSection] = useState<Section>(initialSection)
  const section = availableSections.includes(selected) ? selected : availableSections[0]
  const [editor, edit] = useState<Editor>()
  const [recordingLoss, setRecordingLoss] = useState(false)
  const [error, setError] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    function followInventoryLink() {
      if (!location.hash.startsWith('#stoc')) return
      const query = new URLSearchParams(location.hash.split('?')[1] ?? '')
      setSection(query.get('tab') === 'facturi' && access.receive
        ? 'Facturi' : access.stock ? 'Ingrediente' : 'Aprovizionare')
    }
    window.addEventListener('hashchange', followInventoryLink)
    return () => window.removeEventListener('hashchange', followInventoryLink)
  }, [access.receive, access.stock])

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
  function receiveOrder(id: string) {
    const order = data?.purchases.find(item => item.id === id && item.status === 'open')
    if (!order) {
      setMessage('Comanda s-a schimbat. Verifică lista actualizată.')
      refresh()
      return
    }
    setMessage('')
    edit({ kind: 'resolve', order, receive: true })
  }
  return <div className="dv-section inv-panel">
    <div className="dv-tools" role="group" aria-label="Secțiuni gestiune">
      {availableSections.map(label => <button key={label} aria-pressed={section === label}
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
        ? <Invoices revision={revision} slug={slug} owner={board.role === 'admin'} canReceive={access.receive}
          canViewCosts={access.costs} receipts={data.invoices} ingredients={ingredients} createIngredient={createIngredient}
          saved={saved} clear={() => setMessage('')} />
        : <>
          {section === 'Aprovizionare' && access.supply &&
            <Procurement {...props} onReceive={access.receive ? receiveOrder : undefined} />}
          {section === 'Ingrediente' && access.stock && !!data.ingredients.length &&
            <div className="inv-row">
              <button className="dv-secondary" onClick={() => { setMessage(''); setRecordingLoss(true) }}>
                Înregistrează pierdere
              </button>
            </div>}
          <List section={section} data={data} ingredients={ingredients} access={access}
            edit={choice => { setMessage(''); edit(choice) }} />
        </>}
      {recordingLoss && access.stock && <LossDialog slug={slug}
        ingredients={data.ingredients.map(item => ({ id: item.id, name: item.name, unit: item.unit, stock: String(item.stock) }))}
        close={() => setRecordingLoss(false)} saved={() => {
          setRecordingLoss(false)
          setMessage('Pierderea a fost înregistrată în fișa de stoc.')
          refresh()
        }} />}
      {editor && <InventoryDialog editor={editor} slug={slug} ingredients={ingredients}
        canViewCosts={access.costs} close={() => edit(undefined)} saved={saved} />}
    </div>}
  </div>
}
