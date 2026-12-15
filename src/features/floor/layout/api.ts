import { db } from '../../../shared/api/supabase'
import { validLandmarks } from './landmarks'
import type { Door, Level, Placement, Plan, Snapshot, XY } from './types'

const integer = Number.isSafeInteger

function position(p: XY) {
  return p && integer(p.x) && integer(p.y)
}

function door(d: Door) {
  return d && integer(d.edge) && integer(d.offset) && integer(d.width) && typeof d.flip === 'boolean'
}

function item(i: Placement) {
  return position(i) && typeof i.pointId === 'string' && integer(i.width) && integer(i.height)
    && typeof i.round === 'boolean'
}

export function isLevel(value: unknown): value is Level {
  const level = value as Level
  return level && typeof level.id === 'string' && typeof level.name === 'string' && typeof level.spaceId === 'string'
    && Array.isArray(level.outline) && level.outline.length >= 3 && level.outline.every(position)
    && Array.isArray(level.walls) && level.walls.every(w => w && position(w.a) && position(w.b))
    && Array.isArray(level.doors) && level.doors.every(door)
    && Array.isArray(level.items) && level.items.every(item)
    && validLandmarks(level.landmarks)
}

export function isSnapshot(value: unknown): value is Snapshot {
  const snapshot = value as Partial<Snapshot> | null
  return integer(snapshot?.revision) && Array.isArray(snapshot?.plan?.spaces)
    && snapshot.plan.spaces.every(s => s && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.kind === 'string')
    && Array.isArray(snapshot.plan.levels)
    && snapshot.plan.levels.every(isLevel)
}

export async function readLayout(slug: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('venue_layout', { venue_slug: slug }).abortSignal(signal)
  if (error || !isSnapshot(data)) throw new Error('Nu am putut citi planul localului.')
  return data
}

export async function saveLayout(slug: string, revision: number, plan: Plan) {
  const { data, error } = await db.rpc('save_venue_layout', {
    venue_slug: slug, expected_revision: revision, floor_plan: plan,
  })
  if (error?.code === '40001') throw new Error('Planul a fost salvat între timp. Reîncarcă versiunea echipei înainte de a continua.')
  if (error?.code === '42501') throw new Error('Doar administratorul poate salva planul localului.')
  if (error?.code === '23503') throw new Error('Un punct cu rezervare trebuie păstrat în același spațiu. Verifică alocarea în Rezervări.')
  if (error?.code === '22023') throw new Error('Verifică dimensiunile, nivelurile, reperele și punctele de servire.')
  if (error || !integer(data)) throw new Error('Salvarea nu a fost confirmată. Verifică planul echipei.')
  return data
}
