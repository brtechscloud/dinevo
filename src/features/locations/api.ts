import { db } from '../../shared/api/supabase'
import type { Venue } from '../../shared/workspace'

export const destinations: Record<string, string> = {
  sala: 'Planul locației', rezervari: 'Rezervări', cereri: 'Cereri', comenzi: 'Comenzi de confirmat',
  bucatarie: 'Bucătărie și bar', note: 'Note de plată', echipa: 'Echipă',
}

export type Edit = { type: 'organization', venue: Venue } | { type: 'location', venue?: Venue }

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
