import { db } from '../../shared/api/supabase'
import type { Json } from '../../shared/api/database.types'
import type { Venue } from '../../shared/workspace'

export const destinations: Record<string, string> = {
  sala: 'Planul locației', rezervari: 'Rezervări', cereri: 'Cereri', comenzi: 'Comenzi de confirmat',
  bucatarie: 'Bucătărie și bar', note: 'Note de plată', echipa: 'Echipă',
}

export type Edit = { type: 'organization', venue: Venue } | { type: 'location', venue?: Venue }
export type Company = { cif: string, name: string, revision: string, locations: string[] }

function isCompany(value: Json): value is Company {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && typeof value.cif === 'string' && typeof value.name === 'string' && typeof value.revision === 'string'
    && Array.isArray(value.locations) && value.locations.every(slug => typeof slug === 'string')
}

export async function listCompanies(signal: AbortSignal): Promise<Company[]> {
  const { data, error } = await db.rpc('fiscal_companies').abortSignal(signal)
  if (error || !Array.isArray(data) || !data.every(isCompany)) throw new Error('Nu am putut încărca firmele.')
  return data
}

export class ReloadCompanies extends Error {}

export async function saveCompany(company: Company | undefined, fields: FormData) {
  const name = String(fields.get('name') ?? '').trim()
  const cif = company?.cif ?? String(fields.get('cif') ?? '').trim().replace(/^RO\s*/i, '')
  const locations = fields.getAll('venues').map(String)
  if (!name || name.length > 100) throw new Error('Introdu denumirea completă a firmei în cel mult 100 de caractere.')
  if (!/^[1-9]\d{1,9}$/.test(cif)) throw new Error('CIF-ul trebuie să aibă între 2 și 10 cifre și să înceapă cu o cifră diferită de zero.')
  if (!locations.length) throw new Error('Selectează cel puțin un punct de lucru.')
  const { error } = await db.rpc('save_fiscal_company', {
    company_name: name, buyer_cif: cif, venue_slugs: locations, expected_revision: company?.revision,
  })
  if (!error) return
  if (error.code === '40001') throw new ReloadCompanies('Datele firmei s-au schimbat între timp.')
  if (error.code === 'PT409') throw new ReloadCompanies('O locație este asociată altei firme sau are o livrare în așteptare.')
  if (error.code === '23505') throw new Error('Există deja o firmă cu acest CIF.')
  if (error.code === '22023') throw new Error('Verifică denumirea firmei, CIF-ul și punctele de lucru.')
  throw new ReloadCompanies('Nu am putut confirma salvarea. Verifică lista firmelor înainte de a reîncerca.')
}

export async function save(edit: Edit, data: FormData, key: string) {
  const name = String(data.get('name') ?? '').trim()
  if (!name) throw new Error('Introdu un nume.')
  const { venue } = edit
  const { error } = edit.type === 'organization'
    ? await db.rpc('rename_organization', { organization_name: name, expected_revision: edit.venue.organization_revision! })
    : await db.rpc('save_location', {
      venue_name: name, address: String(data.get('address') ?? '').trim(), staff_home: String(data.get('home')),
      request_id: key, venue_slug: venue?.slug, expected_revision: venue?.revision,
    })
  if (error?.code === '40001') throw new Error('Datele s-au schimbat. Reîncarcă pagina înainte de a continua.')
  if (error) throw new Error('Nu am putut confirma salvarea. Verifică lista locațiilor.')
}
