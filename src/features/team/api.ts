import { db } from '../../shared/api/supabase'

const errors: Record<string, string> = {
  '23505': 'Actualizează lista echipei și verifică tura.',
  '23503': 'Repartizează mesele active înainte de a încheia tura.',
  '42501': 'Nu ai acces la această operațiune.',
  '22023': 'Verifică denumirea introdusă.',
  P0002: 'Elementul nu mai există. Reîncarcă pagina.',
}

function failure(code: string) {
  return new Error(errors[code] ?? 'Modificarea nu a fost confirmată. Reîncarcă pagina.')
}

export async function setShift(id: string, working: boolean) {
  const { error } = await db.rpc('set_shift', { member_id: id, working })
  if (error) throw failure(error.code)
}

export async function removeStaff(id: string) {
  const { error } = await db.rpc('remove_staff', { member_id: id })
  if (error) throw failure(error.code)
}

export type InviteInfo = { name: string, expires: string }
type Link = { id: string, expires: string }
export type StaffLinks = { name: string, links: Link[] }
export type NewLink = Link & { code: string }

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function link(value: unknown): value is Link {
  return record(value) && typeof value.id === 'string'
    && typeof value.expires === 'string' && Number.isFinite(Date.parse(value.expires))
}

export async function activeInvites(slug: string, signal: AbortSignal): Promise<StaffLinks> {
  const { data, error } = await db.rpc('staff_invites', { venue_slug: slug }).abortSignal(signal)
  if (error || !record(data) || typeof data.name !== 'string' || !Array.isArray(data.links) || !data.links.every(link)) {
    throw new Error('Nu am putut citi invitațiile active.')
  }
  return { name: data.name, links: data.links }
}

export async function createInvite(slug: string): Promise<NewLink> {
  const { data, error } = await db.rpc('create_staff_link', { venue_slug: slug })
  if (error || !link(data) || !('code' in data) || typeof data.code !== 'string') throw failure(error?.code ?? '')
  return { code: data.code, id: data.id, expires: data.expires }
}

export async function revokeInvite(slug: string, id: string) {
  const { error } = await db.rpc('revoke_staff_invite', { venue_slug: slug, invite_id: id })
  if (error?.code === 'P0002') throw new Error('Invitația nu mai este activă. Verifică și lista echipei.')
  if (error) throw failure(error.code)
}

export async function previewInvite(code: string, signal?: AbortSignal): Promise<InviteInfo | null> {
  if (!/^[a-f0-9]{32}$/i.test(code)) return null
  const request = db.rpc('preview_staff_invite', { invite_code: code })
  const { data, error } = await (signal ? request.abortSignal(signal) : request)
  if (!error && !data) return null
  if (error || !record(data) || typeof data.name !== 'string'
    || typeof data.expires !== 'string' || !Number.isFinite(Date.parse(data.expires))) {
    throw new Error('Nu am putut verifica invitația. Încearcă din nou.')
  }
  return { name: data.name, expires: data.expires }
}

export async function joinStaff(code: string, name: string): Promise<string> {
  const { data, error } = await db.rpc('join_staff', { invite_code: code, staff_name: name })
  if (error?.code === '22023') throw new Error('Codul este invalid, expirat sau a fost deja folosit.')
  if (error?.code === '42501') throw new Error('Administratorul nu poate accepta invitații la propriul local.')
  if (error?.code === '23505') throw new Error('Contul sau numele afișat este deja în echipă. Verifică localul sau alege un alt nume.')
  if (error || !data) throw failure(error?.code ?? '')
  return data
}
