import { db } from '../../shared/api/supabase'

const errors: Record<string, string> = {
  '23505': 'Există deja un punct cu această denumire.',
  '23503': 'Închide cererile active înainte de a elimina punctul.',
  '42501': 'Nu ai acces la această operațiune.',
  '22023': 'Verifică denumirea introdusă.',
  P0002: 'Elementul nu mai există. Reîncarcă pagina.',
}

function failure(code: string) {
  return new Error(errors[code] ?? 'Modificarea nu a fost confirmată. Reîncarcă pagina.')
}

export async function addPoint(slug: string, label: string) {
  const { data, error } = await db.rpc('add_service_point', { venue_slug: slug, point_label: label })
  if (error || !data) throw failure(error?.code ?? '')
}

export async function removePoint(id: string) {
  const { error } = await db.rpc('remove_service_point', { point_id: id })
  if (error) throw failure(error.code)
}

export async function removeStaff(id: string) {
  const { error } = await db.rpc('remove_staff', { member_id: id })
  if (error) throw failure(error.code)
}

export async function createInvite(slug: string): Promise<string> {
  const { data, error } = await db.rpc('create_staff_invite', { venue_slug: slug })
  if (error || !data) throw failure(error?.code ?? '')
  return data
}

export async function joinStaff(code: string, name: string): Promise<string> {
  const { data, error } = await db.rpc('join_staff', { invite_code: code, staff_name: name })
  if (error?.code === '22023') throw new Error('Codul este invalid, expirat sau a fost deja folosit.')
  if (error?.code === '23505') throw new Error('Contul sau numele afișat este deja în echipă. Verifică localul sau alege un alt nume.')
  if (error || !data) throw failure(error?.code ?? '')
  return data
}
