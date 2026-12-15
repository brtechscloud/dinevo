import { db } from '../../shared/api/supabase'

export type Kind = 'point' | 'product'
export type Thumbnail = { id: string, thumb: string }
type Cover = Thumbnail & { target: string }

export const jpeg = (payload: string) => 'data:image/jpeg;base64,' + payload

function isThumbnail(value: unknown): value is Thumbnail {
  return !!value && typeof value === 'object' && 'id' in value && typeof value.id === 'string'
    && 'thumb' in value && typeof value.thumb === 'string'
}

function isCover(value: unknown): value is Cover {
  return isThumbnail(value) && 'target' in value && typeof value.target === 'string'
}

const unavailable = 'Nu am putut încărca fotografiile.'

export async function thumbnails(slug: string, kind: Kind, signal: AbortSignal) {
  const { data, error } = await db.rpc('media_thumbnails', {
    venue_slug: slug, target_kind: kind,
  }).abortSignal(signal)
  const items: unknown = data
  if (error || !Array.isArray(items) || !items.every(isCover)) throw new Error(unavailable)
  return new Map(items.map(item => [item.target, item]))
}

export async function gallery(pointRef: string, slug: string, signal: AbortSignal): Promise<Thumbnail[]> {
  const { data, error } = await db.rpc('point_gallery', { point_ref: pointRef, venue_slug: slug }).abortSignal(signal)
  if (error || !Array.isArray(data) || !data.every(isThumbnail)) throw new Error(unavailable)
  return data
}

export async function editable(id: string, kind: Kind, signal: AbortSignal): Promise<Thumbnail[]> {
  const { data, error } = await db.rpc('media_for_edit', { target_id: id, target_kind: kind }).abortSignal(signal)
  if (error || !Array.isArray(data) || !data.every(isThumbnail)) throw new Error(unavailable)
  return data
}

export async function fullPhoto(id: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('media_image', { media_id: id }).abortSignal(signal)
  if (error || !data) throw new Error('Nu am putut încărca fotografia mare.')
  return jpeg(data)
}
