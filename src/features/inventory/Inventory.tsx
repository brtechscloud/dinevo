import { useEffect, useState } from 'react'
import { can, canAny } from '../../shared/permissions'
import type { WorkspaceProps } from '../../shared/workspace'
import { Procurement } from '../procurement'
import { Lots } from '../lots'
import { LotLossDialog, StocktakeDialog } from '../stocktaking'
import { addIngredient, overview } from './api'
import { InventoryDialog } from './Forms'
import { Invoices } from './invoices/Invoices'
import { List, sections, type InventoryAccess, type Section } from './Lists'
import type { Editor, Ingredient, Overview } from './model'
import './inventory.css'

const tabs: Record<Section, string> = {
  Ingrediente: 'ingrediente', Loturi: 'loturi', Rețete: 'retete', Aprovizionare: 'aprovizionare',
  Facturi: 'facturi', Mișcări: 'miscari',
}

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
  function sectionFromHash(): Section {
    const tab = new URLSearchParams(location.hash.split('?')[1] ?? '').get('tab')
    return availableSections.find(label => tabs[label] === tab) ?? availableSections[0]
  }
  const [data, setData] = useState<Overview>()
  const [selected, setSection] = useState<Section>(sectionFromHash)
  const section = availableSections.includes(selected) ? selected : availableSections[0]
  const [editor, edit] = useState<Editor>()
  const [posting, setPosting] = useState<{ kind: 'count' | 'loss', ingredientId?: string }>()
  const [error, setError] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    function followInventoryLink() {
      if (!location.hash.startsWith('#stoc')) return
      setSection(sectionFromHash())
    }
    window.addEventListener('hashchange', followInventoryLink)
    window.addEventListener('popstate', followInventoryLink)
    return () => {
      window.removeEventListener('hashchange', followInventoryLink)
      window.removeEventListener('popstate', followInventoryLink)
    }
  }, [access.receive, access.stock, access.supply])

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
          const hash = '#stoc?tab=' + tabs[label]
          if (location.hash !== hash) history.pushState(null, '', hash)
        }}>{label}</button>)}
    </div>
    {error && <div className="dv-tools" role="alert">
      <span className="error">Nu am putut actualiza gestiunea.</span>
      <button className="text-button" onClick={refresh}>Reîncarcă lista</button>
    </div>}
    {message && <p className="inv-saved" role="status">{message}</p>}
    {!data && !error && <p role="status">Se încarcă gestiunea…</p>}
    {data && <div className="dv-surface dv-section">
      {section === 'Loturi' ? (access.stock && <Lots {...props} />) : section === 'Facturi'
        ? <Invoices revision={revision} slug={slug} owner={board.role === 'admin'} canReceive={access.receive}
          canViewCosts={access.costs} receipts={data.invoices} ingredients={ingredients} createIngredient={createIngredient}
          saved={saved} clear={() => setMessage('')} />
        : <>
          {section === 'Aprovizionare' && access.supply &&
            <Procurement {...props} onReceive={access.receive ? receiveOrder : undefined} />}
          {section === 'Ingrediente' && access.stock &&
            <div className="inv-row">
              <button className="dv-secondary" onClick={() => { setMessage(''); setPosting({ kind: 'count' }) }}>
                Inventar fizic
              </button>
              <button className="dv-secondary" onClick={() => { setMessage(''); setPosting({ kind: 'loss' }) }}>
                Înregistrează pierdere
              </button>
            </div>}
          <List section={section} data={data} ingredients={ingredients} access={access}
            post={(kind, ingredientId) => { setMessage(''); setPosting({ kind, ingredientId }) }}
            edit={choice => { setMessage(''); edit(choice) }} />
        </>}
      {posting && access.stock && (posting.kind === 'count' ? <StocktakeDialog slug={slug}
        ingredientId={posting.ingredientId} close={() => setPosting(undefined)} saved={() => {
          setPosting(undefined); setMessage('Inventarul a fost înregistrat.'); refresh()
        }} /> : <LotLossDialog slug={slug} ingredientId={posting.ingredientId} close={() => setPosting(undefined)} saved={() => {
          setPosting(undefined); setMessage('Pierderea a fost înregistrată în fișa de stoc.'); refresh()
        }} />)}
      {editor && <InventoryDialog editor={editor} slug={slug} ingredients={ingredients}
        canViewCosts={access.costs} close={() => edit(undefined)} saved={saved} />}
    </div>}
  </div>
}
