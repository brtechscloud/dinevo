import { App } from '@modelcontextprotocol/ext-apps'
import { createRoot } from 'react-dom/client'
import type { ComponentProps } from 'react'
import '../../../brand/tokens.css'
import './main.css'
import { Invoice } from './invoice'

const app = new App({ name: 'dinevo.ro', version: '0.1.0' }, { })
const root = createRoot(document.querySelector('main')!)
type Response = Awaited<ReturnType<App['callServerTool']>>
type Venue = { slug: string, name: string, role: string, organization: string }
type State = {
  status: string, action: string, message?: string, local: string,
  location?: Venue, proposal?: number, result?: unknown, preview?: unknown,
}
const titles: Record<string, string> = {
  create_menu: 'Prima locație', rename_organization: 'Redenumirea organizației', add_location: 'Locație nouă',
  edit_location: 'Modificarea locației', rename_menu: 'Redenumirea locației', save_category: 'Categorie',
  save_product: 'Produs', organize_menu: 'Organizarea meniului', set_shift: 'Modificarea turei',
  remove_staff: 'Retragerea accesului', create_staff_link: 'Invitație de ospătar', join_staff: 'Înscriere în echipă',
  revoke_staff_invite: 'Revocarea invitației', configure_point: 'Punct de servire', remove_service_point: 'Ștergerea punctului',
  save_venue_layout: 'Planul locației', place_point: 'Poziția pe plan', open_visit: 'Deschiderea vizitei',
  close_visit: 'Închiderea vizitei', set_visit_size: 'Număr de persoane', assign_visit: 'Repartizarea vizitei',
  advance_service: 'Cerere de servire', set_routing: 'Stație și opțiuni', decide_order: 'Decizia asupra comenzii',
  advance_item: 'Etapa de preparare', record_payment: 'Înregistrarea încasării', clear_visit_cart: 'Golirea coșului',
  save_reservation: 'Rezervare', propose_reservation: 'Propunere de loc', reservation_action: 'Starea rezervării',
  save_customer: 'Fișă client', import_delivery: 'Importul livrării', add_ingredient: 'Ingredient nou',
  count_stock: 'Corecția stocului', set_auto_stock: 'Disponibilitate automată', set_recipe: 'Rețetă',
  create_purchase: 'Aprovizionare', resolve_purchase: 'Primirea sau anularea aprovizionării',
  request_reservation: 'Cerere de rezervare', answer_reservation: 'Răspuns la propunere', dismiss_reservation: 'Ascunderea rezervării',
  request_service: 'Solicitare de servire', join_visit: 'Participare la vizită', add_cart_item: 'Adăugare în coș',
  set_cart_quantity: 'Cantitate în coș', place_order: 'Trimiterea comenzii',
}
const labels: Record<string, string> = {
  name: 'Nume', before: 'Înainte', after: 'După', item_name: 'Ingredient', unit_code: 'Unitate', opening_qty: 'Sold inițial',
  quantity: 'Cantitate', min_qty: 'Prag minim', lines: 'Linii', working: 'În tură', accept: 'Acceptare',
  guests_count: 'Persoane', reason: 'Motiv', label: 'Loc', price_bani: 'Preț (bani)', description: 'Descriere',
  manual_available: 'Disponibil manual', member: 'Angajat', supplier: 'Furnizor', amount_bani: 'Încasare (bani)',
  tip_bani: 'Bacșiș (bani)', method: 'Metodă', starts_at: 'Început', ends_at: 'Sfârșit', contact: 'Contact',
}

function Details({ value }: { value: unknown }) {
  if (typeof value !== 'object' || value === null) return <b>{value == null ? '—' :
    typeof value === 'boolean' ? value ? 'Da' : 'Nu' : String(value)}</b>
  return <dl>{Object.entries(value).map(([field, item]) =>
    <div key={field}><dt>{Array.isArray(value) ? Number(field) + 1 : labels[field] ?? field.replaceAll('_', ' ')}</dt>
      <dd><Details value={item} /></dd></div>)}</dl>
}

let revision = 0
function display(response: Response) {
  const data = response.structuredContent as State | undefined
  const meta = response._meta
  const id = ++revision
  if (!data) return root.render(<p role="alert">Rezultat indisponibil. Recitește starea în conversație.</p>)
  const feedback = document.querySelector<HTMLElement>('#feedback')!
  feedback.textContent = ''
  async function call(name: string, args: Record<string, unknown>) {
    if (id !== revision || document.body.hasAttribute('aria-busy')) return
    document.body.setAttribute('aria-busy', 'true')
    feedback.textContent = ''
    try {
      const result = await app.callServerTool({ name,
        arguments: name === 'confirm_action' ? { ...args, proof: meta?.proof } : args })
      if (revision !== id) return
      if (result.isError) {
        const first = result.content[0]
        feedback.textContent = first?.type === 'text' ? first.text : 'Verifică datele și recitește starea.'
      } else display(result)
    } catch {
      feedback.textContent = 'Confirmare indisponibilă. Cere starea propunerii în conversație înainte de o nouă încercare.'
    } finally { document.body.removeAttribute('aria-busy') }
  }
  const open = async () => {
    try {
      if (!(await app.openLink({ url: data.local })).isError) return
    } catch { /* No link support in some hosts. */ }
    feedback.textContent = 'Deschide pe calculatorul tău ' + data.local
  }
  if (data.status === 'choose') {
    root.render(<section className="card"><h2>Alege locația</h2>
      {(data.result as Venue[]).map(venue => <button key={venue.slug}
        disabled={!meta?.args || (meta?.requiresAdmin === true && venue.role !== 'admin')}
        onClick={() => call(data.action, { ...meta?.args as object, slug: venue.slug })}>
        {venue.name} · {venue.organization} · {venue.role === 'admin' ? 'Administrator' : 'Ospătar'}</button>)}
    </section>)
  } else if (data.status === 'session') {
    const { venues, authenticated } = data.result as { venues: Venue[], authenticated: boolean }
    root.render(<section className="card"><h2>dinevo.ro</h2>
      {venues.map(venue => <p key={venue.slug}><b>{venue.name}</b> · {venue.organization} · {venue.role === 'admin' ? 'Administrator' : 'Ospătar'}<br/><small>{venue.slug}</small></p>)}
      <button onClick={open}>{authenticated ? 'Cont și fișiere' : 'Conectează contul local'}</button>
      <button className="alt" onClick={() => call('dinevo_session', {})}>Actualizează locațiile</button></section>)
  } else if (data.action === 'receive_invoice' && data.location && (data.status !== 'review' || meta?.proof)) {
    const invoice = { ...data, ingredients: meta?.ingredients,
      message: ['review','saved'].includes(data.status) ? undefined : data.message }
    root.render(<Invoice key={id} data={invoice as ComponentProps<typeof Invoice>['data']} call={call} />)
  } else {
    root.render(<section className="card"><b>{data.location?.name ?? 'dinevo.ro'}{data.location?.organization && ' · ' + data.location.organization}</b>
      <h2>{titles[data.action] ?? data.action}</h2>
      {data.message && data.status !== 'review' && <p role="status">{data.message}</p>}
      <Details value={data.result ?? data.preview} />
      {data.status === 'review' && (meta?.proof ? <>
        <button onClick={() => call('confirm_action', { proposal: data.proposal, accept: true })}>Confirmă operațiunea</button>
        <button className="alt" onClick={() => call('confirm_action', { proposal: data.proposal, accept: false })}>Renunță</button>
      </> : <button onClick={open}>Verifică pe pagina locală</button>)}
    </section>)
  }
}

app.ontoolresult = display
app.ontoolcancelled = () => root.render(<p>Operațiune anulată.</p>)
app.connect().catch(() => root.render(<p role="alert">Componenta necesită o gazdă MCP Apps.</p>))
