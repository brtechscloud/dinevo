import { Plus } from 'lucide-react'
import { date, money, qty, stockReason, totalCost, type Editor, type IngredientIndex, type Overview } from './model'

export const sections = ['Ingrediente', 'Loturi', 'Rețete', 'Aprovizionare', 'Facturi', 'Mișcări'] as const
export type Section = typeof sections[number]
export type InventoryAccess = {
  stock: boolean
  receive: boolean
  supply: boolean
  costs: boolean
  finance: boolean
}
type Props = {
  data: Overview, ingredients: IngredientIndex, access: InventoryAccess, edit: (editor: Editor) => void
  post: (kind: 'count' | 'loss', ingredientId?: string) => void
}

function Stock({ data, edit, access, post }: Props) {
  const low = data.ingredients.filter(item => item.usable_stock <= item.minimum)
  return <>
    <div className="inv-row">
      <p>{!data.ingredients.length ? 'Adaugă primul ingredient pentru rețete și aprovizionare.' :
        low.length ? <strong className="inv-low">La prag sau sub minim · {low.length}</strong> : 'Toate stocurile sunt peste prag.'}</p>
      <button className="primary" onClick={() => edit({ kind: 'new' })}><Plus /> Ingredient nou</button>
    </div>
    {!!data.ingredients.length && <div className="dv-scroll">
      <table className="dv-table"><thead><tr>
        <th>Ingredient</th><th>Stoc fizic · bucătărie și bar</th><th>Disponibil pentru servire</th><th>Minim</th>{access.costs && <th>Ultimul cost</th>}<th>Acțiuni</th>
      </tr></thead><tbody>
        {data.ingredients.map(item => <tr key={item.id}>
          <td>{item.name}</td>
          <td>{qty(item.stock)} {item.unit}</td>
          <td>{qty(item.usable_stock)} {item.unit}
            {item.usable_stock <= item.minimum && <small className="inv-low">Stoc scăzut</small>}
          </td>
          <td>{qty(item.minimum)} {item.unit}</td>
          {access.costs && <td>{money(item.unit_bani)}{item.unit_bani !== null && '/' + item.unit}</td>}
          <td><div className="dv-tools">
            <button className="text-button" onClick={() => post('count', item.id)}>Inventar fizic</button>
            <button className="text-button" onClick={() => post('loss', item.id)}>Înregistrează pierdere</button>
            <button className="text-button" onClick={() => edit({ kind: 'count', ingredient: item })}>Modifică pragul</button>
          </div></td>
        </tr>)}
      </tbody></table>
    </div>}
  </>
}

function Recipes({ data, ingredients, edit, access }: Props) {
  if (!data.products.length) return <p>Adaugă un produs în meniu pentru a-i defini rețeta.</p>
  return <>
    <p>La acceptarea comenzii, consumul folosește loturile în ordinea expirării, din bucătărie și bar.{access.costs && ' Costul efectiv folosește prețurile loturilor consumate.'}</p>
    <div className="dv-scroll"><table className="dv-table"><thead><tr>
      <th>Produs</th><th>Ingrediente pe porție</th>{access.costs && <th>Cost estimat</th>}{access.finance && <th>Preț meniu</th>}<th>Disponibilitate</th><th>Rețetă</th>
    </tr></thead><tbody>
      {data.products.map(item => <tr key={item.id}>
        <td>{item.name}<small>{item.category}</small></td>
        <td>{!item.recipe.length ? 'Fără rețetă' : item.recipe.map(line => {
          const ingredient = ingredients.get(line.ingredient_id)!
          return <div key={ingredient.id}>{ingredient.name} · {qty(line.quantity)} {ingredient.unit}</div>
        })}</td>
        {access.costs && <td>{money(totalCost(item.recipe, ingredients))}</td>}
        {access.finance && <td>{money(item.price_bani)}</td>}
        <td>
          {item.recipe.length || item.auto_stock ? <button className="text-button"
            aria-label={'Disponibilitate pentru ' + item.name}
            onClick={() => edit({ kind: 'availability', product: item, revision: data.revision })}>
            {item.auto_stock && item.recipe.length ? 'Automată' : 'Manuală'}
          </button> : 'Manuală'}
          <small className={item.effective_available ? undefined : 'inv-low'}>{stockReason(item, ingredients)}</small>
        </td>
        <td><button className="text-button" onClick={() => edit({ kind: 'recipe', product: item })}>
          {item.recipe.length ? 'Editează' : 'Adaugă'}
        </button></td>
      </tr>)}
    </tbody></table></div>
  </>
}

function Purchases({ data, ingredients, edit, access }: Props) {
  if (access.supply) return access.costs ? <div className="inv-row">
    <button className="text-button" onClick={() => edit({ kind: 'purchase' })}>
      <Plus /> Comandă rapidă fără fișă de furnizor
    </button>
  </div> : null
  return <>
    <div className="inv-row">
      <p>Comenzi deschise și ultimele 50 de comenzi încheiate.</p>
    </div>
    {!data.purchases.length ? <p>Nu ai înregistrat comenzi de aprovizionare.</p> :
      <div className="dv-scroll"><table className="dv-table"><thead><tr>
        <th>Furnizor</th><th>Ingrediente</th>{access.costs && access.finance && <th>Total</th>}<th>Recepție</th>
      </tr></thead><tbody>
        {data.purchases.map(order => <tr key={order.id}>
          <td>{order.supplier}<small>{date(order.created_at)}</small></td>
          <td>{order.lines.map(line => {
            const item = ingredients.get(line.ingredient_id)!
            return <div key={item.id}>{item.name} · {qty(line.quantity)} {item.unit}{access.costs && ` × ${money(line.unit_bani)}/${item.unit}`}</div>
          })}</td>
          {access.costs && access.finance && <td>{money(totalCost(order.lines, ingredients))}</td>}
          <td>{order.status === 'open' ? <div className="dv-tools">
            {access.receive && <button className="dv-secondary" onClick={() => edit({ kind: 'resolve', order, receive: true })}>Recepționează</button>}
          </div> : <>{order.status === 'received' ? 'Recepționată' : 'Anulată'}
            {order.resolved_at && <small>{date(order.resolved_at)}</small>}</>}</td>
        </tr>)}
      </tbody></table></div>}
  </>
}

function Movements({ data, ingredients, access }: Props) {
  if (!data.moves.length) return <p>Încă nu există mișcări de stoc.</p>
  return <>
    <p>Ultimele 100 de mișcări, de la cea mai recentă.</p>
    <div className="dv-scroll"><table className="dv-table"><thead><tr>
      <th>Dată</th><th>Ingredient</th><th>Motiv</th><th>Mișcare</th><th>Sold</th>{access.costs && <th>Cost unitar</th>}
    </tr></thead><tbody>
      {data.moves.map(move => {
        const item = ingredients.get(move.ingredient_id)!
        return <tr key={move.id}>
          <td>{date(move.recorded_at)}</td><td>{item.name}</td><td>{move.reason}</td>
          <td>{move.delta > 0 ? '+' : ''}{qty(move.delta)} {item.unit}</td>
          <td>{qty(move.balance)} {item.unit}</td>{access.costs && <td>{money(move.unit_bani)}</td>}
        </tr>
      })}
    </tbody></table></div>
  </>
}

export function List({ section, ...props }: Props & {section: Exclude<Section, 'Facturi' | 'Loturi'>}) {
  if (section === 'Ingrediente') return <Stock {...props} />
  if (section === 'Rețete') return <Recipes {...props} />
  if (section === 'Aprovizionare') return <Purchases {...props} />
  return <Movements {...props} />
}
