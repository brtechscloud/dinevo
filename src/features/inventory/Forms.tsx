import { useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { Dialog } from '../../shared/ui/Dialog'
import { IconButton } from '../../shared/ui/IconButton'
import { asLei } from '../menu'
import * as api from './api'
import { decimal, money, qty, stockReason, totalCost, type Editor, type Ingredient, type IngredientIndex, type Part } from './model'
import { useRequestId } from './useRequestId'

type Props = {
  slug: string
  editor: Editor
  ingredients: IngredientIndex
  canViewCosts: boolean
  close: () => void
  saved: (message: string) => void
}

function StockFields({ item, canViewCosts }: {item?: Ingredient, canViewCosts: boolean}) {
  const [unit, setUnit] = useState(item?.unit ?? 'kg')
  return <>
    {item
      ? <p>{item.name} · Stoc înregistrat {qty(item.stock)} {unit}</p>
      : <>
        <label>Ingredient<input name="name" required maxLength={80} placeholder="Ex. Lapte integral" /></label>
        <label>Unitate de măsură
          <select name="unit" value={unit} onChange={event => setUnit(event.target.value as Ingredient['unit'])}>
            <option value="kg">Kilograme</option><option value="l">Litri</option><option value="buc">Bucăți</option>
          </select>
        </label>
      </>}
    <div className="inv-pair">
      {!item && <label>Stoc inițial ({unit})
        <input name="stock" inputMode="decimal" required defaultValue="0" />
      </label>}
      <label>Prag minim ({unit})
        <input name="minimum" inputMode="decimal" required defaultValue={qty(item?.minimum ?? 0)} />
      </label>
    </div>
    {item
      ? <label>Motiv<input name="reason" maxLength={100} required defaultValue="Modificare prag minim" /></label>
      : canViewCosts && <label>Cost inițial (lei/{unit})<input name="cost" inputMode="decimal" placeholder="Opțional" /></label>}
  </>
}

function LineFields({ ingredients, recipe, canViewCosts }: {ingredients: IngredientIndex, recipe?: Part[], canViewCosts: boolean}) {
  const [lines, setLines] = useState<Part[]>(recipe ?? [])
  const unused = [...ingredients.values()].filter(item => !lines.some(line => line.ingredient_id === item.id))
  const [selected, select] = useState('')
  const current = unused.find(item => item.id === selected) ?? unused[0]
  function add() {
    setLines([...lines, { ingredient_id: current.id, quantity: 0 }])
    select('')
  }
  return <>
    {!recipe && <label>Furnizor<input required name="supplier" maxLength={100} /></label>}
    <p>{recipe ? 'Cantități pentru o porție. Pentru 150 ml scrie 0,15 l. Costul afișat folosește ultimul preț de achiziție.'
      : 'Comanda se înregistrează intern. Stocul se actualizează la recepție.'}</p>
    {lines.map(line => {
      const item = ingredients.get(line.ingredient_id)!
      return <div key={item.id} className="inv-line">
        <div className="inv-row"><strong>{item.name}</strong>
          <IconButton label={'Elimină ' + item.name} onClick={() => setLines(lines.filter(other => other !== line))}><X /></IconButton>
        </div>
        <input type="hidden" name="ingredient" value={item.id} />
        <div className="inv-pair">
          <label>Cantitate ({item.unit})
            <input required name="quantity" inputMode="decimal" defaultValue={line.quantity ? qty(line.quantity) : ''} />
          </label>
          {recipe ? canViewCosts && <p>{money(item.unit_bani)}{item.unit_bani !== null && '/' + item.unit}</p> :
            <label>Preț (lei/{item.unit})
              <input required name="price" inputMode="decimal" defaultValue={item.unit_bani === null ? '' : asLei(item.unit_bani)} />
            </label>}
        </div>
      </div>
    })}
    {current && lines.length < 100 && <div className="inv-row">
      <label>Ingredient<select value={current.id} onChange={e => select(e.target.value)}>
        {unused.map(item => <option key={item.id} value={item.id}>{item.name} · {item.unit}</option>)}
      </select></label>
      <button type="button" className="dv-secondary" onClick={add}><Plus /> Adaugă</button>
    </div>}
    {!!recipe?.length && !lines.length &&
      <label className="stock"><input type="checkbox" required /> Confirm eliminarea rețetei.</label>}
  </>
}

function Receipt({ editor, ingredients, canViewCosts }: {editor: Extract<Editor, {kind: 'resolve'}>, ingredients: IngredientIndex, canViewCosts: boolean}) {
  const { order, receive } = editor
  return <>
    <strong>{order.supplier}{canViewCosts && ' · ' + money(totalCost(order.lines, ingredients))}</strong>
    {order.lines.map(line => {
      const item = ingredients.get(line.ingredient_id)!
      return <p key={item.id}>{item.name} · {qty(line.quantity)} {item.unit}{canViewCosts && ` × ${money(line.unit_bani)}/${item.unit}`}</p>
    })}
    <p>{receive ? 'Confirmă doar dacă ai primit toate cantitățile. Actualizăm stocurile și ultimele prețuri de achiziție.'
      : 'Comanda va fi anulată. Stocurile rămân neschimbate.'}</p>
  </>
}

async function submit(slug: string, editor: Editor, data: FormData, requestId: (input: unknown) => string) {
  const value = (key: string) => String(data.get(key) ?? '').trim()
  if (editor.kind === 'new') {
    await api.addIngredient(slug, value('name'), value('unit'), decimal(value('stock')), decimal(value('minimum')),
      value('cost') ? decimal(value('cost'), true) : undefined)
    return 'Ingredient adăugat.'
  }
  if (editor.kind === 'count') {
    const stock = editor.ingredient.stock
    const minimum = decimal(value('minimum'))
    const reason = value('reason')
    if (!reason) throw new Error('Introdu motivul corecției.')
    await api.countStock(slug, editor.ingredient, stock, minimum, reason, requestId([stock, minimum, reason]))
    return 'Pragul minim a fost salvat.'
  }
  if (editor.kind === 'availability') {
    const automatic = data.has('automatic')
    await api.setAutoStock(slug, editor.product.id, editor.revision, automatic)
    return automatic ? 'Verificarea automată a stocului este activă.' : 'Disponibilitatea se stabilește manual.'
  }
  if (editor.kind === 'resolve') {
    await api.resolve(slug, editor.order.id, editor.receive)
    return editor.receive ? 'Marfa a intrat în stoc.' : 'Comandă anulată.'
  }
  const quantities = data.getAll('quantity')
  const lines = data.getAll('ingredient').map((id, i) => {
    const quantity = decimal(String(quantities[i]))
    if (!quantity) throw new Error('Introdu o cantitate mai mare decât zero.')
    return { ingredient_id: String(id), quantity }
  })
  if (editor.kind === 'recipe') {
    if (!lines.length && !editor.product.recipe.length) throw new Error('Adaugă cel puțin un ingredient.')
    await api.setRecipe(slug, editor.product.id, lines)
    return lines.length ? 'Rețetă salvată.' : 'Rețetă eliminată.'
  }
  if (!lines.length) throw new Error('Adaugă cel puțin un ingredient.')
  const prices = data.getAll('price')
  await api.purchase(slug, value('supplier'), lines.map((line, i) => ({
    ...line, unit_bani: decimal(String(prices[i]), true),
  })))
  return 'Comanda a fost înregistrată.'
}

function title(editor: Editor) {
  switch (editor.kind) {
    case 'new': return 'Ingredient nou'
    case 'count': return 'Modifică pragul minim · ' + editor.ingredient.name
    case 'recipe': return 'Rețetă · ' + editor.product.name
    case 'availability': return 'Disponibilitate · ' + editor.product.name
    case 'purchase': return 'Comandă de aprovizionare'
    case 'resolve': return editor.receive ? 'Recepție marfă' : 'Anulare comandă'
  }
}

export function InventoryDialog({ slug, editor, ingredients, canViewCosts, close, saved }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRequestId()
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      saved(await submit(slug, editor, new FormData(event.currentTarget), requestId))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Verifică datele și reîncearcă.')
      setBusy(false)
    }
  }
  const action = editor.kind === 'resolve' ? (editor.receive ? 'Confirmă recepția' : 'Anulează comanda') :
    editor.kind === 'purchase' ? 'Înregistrează comanda' : 'Salvează'
  return <Dialog close={() => { if (!busy) close() }}>
    <h2 id="dialog-title">{title(editor)}</h2>
    <form onSubmit={save} className="edit-form">
      <fieldset disabled={busy} className="inv-fields">
        {(editor.kind === 'new' || editor.kind === 'count') &&
          <StockFields item={editor.kind === 'count' ? editor.ingredient : undefined} canViewCosts={canViewCosts} />}
        {(editor.kind === 'recipe' || editor.kind === 'purchase') &&
          <LineFields ingredients={ingredients} recipe={editor.kind === 'recipe' ? editor.product.recipe : undefined} canViewCosts={canViewCosts} />}
        {editor.kind === 'availability' && <>
          <p>Acum · {stockReason(editor.product, ingredients)}</p>
          <label className="stock"><input type="checkbox" name="automatic" defaultChecked={editor.product.auto_stock} />
            Verifică automat stocul</label>
          <p>Verificarea folosește loturile neexpirate din bucătărie și bar, în ordinea expirării. Produsul apare epuizat dacă nu ajung pentru o porție.</p>
          <p>Oprirea manuală din meniu are prioritate. Fără rețetă, disponibilitatea se stabilește manual.</p>
        </>}
        {editor.kind === 'resolve' && <Receipt editor={editor} ingredients={ingredients} canViewCosts={canViewCosts} />}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Se salvează…' : action}</button>
    </form>
  </Dialog>
}
