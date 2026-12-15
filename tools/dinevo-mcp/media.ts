import { createHash } from 'node:crypto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QRCodeSVG } from 'qrcode.react'
import sharp from 'sharp'
import { z } from 'zod'
import { fetchPoint } from '../../src/features/guest/api'
import { fetchMenu } from '../../src/features/menu/api'
import { editable, fullPhoto, gallery, thumbnails, type Kind, type Thumbnail } from '../../src/features/media/api'
import type { Json } from '../../src/shared/api/database.types'
import { read, type Context } from './operation'

export function galleryInput(limit: number) {
  return z.strictObject({
    expected: z.array(z.uuid()).max(limit).describe('ID-urile actuale în ordine din gallery_for_edit. [] la creare.'),
    items: z.array(z.union([
      z.strictObject({ id: z.uuid() }),
      z.strictObject({ file: z.string().min(1).max(255) }),
    ])).max(limit).describe('Lista finală. Prima imagine este coperta. Omisiunea unei imagini o șterge.'),
  })
}

type Gallery = z.infer<ReturnType<typeof galleryInput>>

export async function savedPhotos(ctx: Context, kind: Kind, id: string) {
  return (await editable(id, kind, ctx.signal)).map(image => image.id)
}

// Mirror the browser encoder's limits. Decode only approved raster formats and
// strip source metadata before the two JPEGs are sent in the parent's transaction.
async function photoFile(file: File) {
  if (!file.size || file.size > 20 * 1024 * 1024) throw new Error('Alege o fotografie de cel mult 20 MiB.')
  const source = Buffer.from(await file.arrayBuffer())
  const header = source.subarray(0, 12).toString('hex')
  const raster = header.startsWith('ffd8ff') || header.startsWith('89504e470d0a1a0a')
    || (header.startsWith('52494646') && header.endsWith('57454250')) || header.slice(8, 16) === '66747970'
  if (!raster) throw new Error('Alege o fotografie JPEG, PNG, WebP, HEIC sau AVIF.')

  const image = sharp(source, { limitInputPixels: 64_000_000 })
  async function jpeg(edge: number, limit: number, quality: number) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const size = Math.round(edge * .8 ** attempt)
      const bytes = await image.clone().autoOrient().resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#fff' }).jpeg({ quality: quality - attempt * 4 }).toBuffer()
      if (bytes.length <= limit) return bytes.toString('base64')
    }
    throw new Error('Alege o imagine mai mică.')
  }
  try {
    const { format, width, height } = await image.metadata()
    if (!['jpeg', 'png', 'webp', 'heif', 'avif'].includes(format)) throw new Error()
    const photo = await jpeg(1440, 320 * 1024, 84)
    const thumb = await jpeg(224, 18 * 1024, 76)
    const sha256 = createHash('sha256').update(source).digest('hex')
    return { data: { photo, thumb }, preview: { file: file.name, width, height, sha256 } }
  } catch {
    throw new Error('Nu am putut procesa fotografia local. Încearcă un JPEG de maximum 64 de megapixeli.')
  }
}

export async function prepareGallery(ctx: Context, kind: Kind, id: string | undefined, change?: Gallery) {
  if (!change) return {}
  const expected = id ? await savedPhotos(ctx, kind, id) : []
  if (expected.length !== change.expected.length || expected.some((value, i) => value !== change.expected[i])) {
    throw new Error('Galeria s-a schimbat. Verifică imaginile și ordinea prin gallery_for_edit.')
  }
  if (change.items.length === expected.length && change.items.every((item, i) => 'id' in item && item.id === expected[i])) return {}
  const remaining = new Set(expected)
  const items: Json[] = []
  const preview: unknown[] = []
  for (const item of change.items) {
    if ('id' in item) {
      if (!remaining.delete(item.id)) throw new Error('Păstrează fiecare fotografie existentă cel mult o dată.')
      items.push(item)
      preview.push(item)
    } else {
      const file = await photoFile(await ctx.file(item.file))
      items.push(file.data)
      preview.push(file.preview)
    }
  }
  return {
    change: { expected, items },
    preview: { public_gallery: preview, removed: [...remaining], expected },
  }
}

async function view(items: Thumbnail[], index: number, full: boolean, signal: AbortSignal) {
  const ids = items.map(image => image.id)
  if (!ids.length) return { ids }
  const selected = items[index - 1]
  if (!selected) throw new Error('Alege o fotografie disponibilă, începând de la 1.')
  const data = full ? (await fullPhoto(selected.id, signal)).split(',')[1] : selected.thumb
  return { ids, index, image: { type: 'image', mimeType: 'image/jpeg', data } }
}

const size = { full: z.boolean().default(false), index: z.int().min(1).max(8).default(1) }

export const mediaOperations = [
  read({
    name: 'menu_qr', section: '/m/:slug', access: 'public',
    description: 'Generează codul QR și linkul meniului sau al punctului scanat. Opțional întoarce și sursa SVG.',
    input: z.strictObject({ point_id: z.uuid().optional(), svg: z.boolean().default(false) }),
    async read({ slug, origin, signal }, { point_id, svg }) {
      const name = point_id ? await fetchPoint(slug, point_id, signal) : (await fetchMenu(slug, signal)).name
      if (!name) throw new Error('Punctul nu aparține locației alese.')
      const url = new URL('/m/' + slug, origin)
      if (point_id) url.searchParams.set('point', point_id)
      const markup = renderToStaticMarkup(createElement(QRCodeSVG, {
        value: url.href, level: 'M', marginSize: 4, size: 448, fgColor: '#143d31', xmlns: 'http://www.w3.org/2000/svg',
      }))
      const png = await sharp(Buffer.from(markup)).png().toBuffer()
      return { name, url: url.href, svg: svg ? markup : undefined,
        image: { type: 'image', mimeType: 'image/png', data: png.toString('base64') } }
    },
  }),
  read({
    name: 'photo', section: '/m/:slug', access: 'public',
    description: 'Vezi fotografia unui produs (product_id) sau galeria unui loc (point_ref din planul public de rezervare). O singură țintă. index începe de la 1.',
    input: z.strictObject({ ...size, product_id: z.uuid().optional(), point_ref: z.string().regex(/^[0-9a-f]{64}$/).optional() }),
    async read({ slug, signal }, { product_id, point_ref, index, full }) {
      if (!!point_ref === !!product_id) throw new Error('Alege fie un produs, fie referința publică a unui loc.')
      if (point_ref) return view(await gallery(point_ref, slug, signal), index, full, signal)
      const product = (await fetchMenu(slug, signal)).products.find(item => item.id === product_id)
      if (!product) throw new Error('Produsul lipsește din meniul ales.')
      const cover = (await thumbnails(slug, 'product', signal)).get(product.id)
      return cover ? view([cover], index, full, signal) : { ids: [], image_url: product.image_url, sample_image: product.sample_image }
    },
  }),
  read({
    name: 'point_cover', section: '#sala', access: 'team',
    description: 'Vezi coperta unui punct din planul echipei.',
    input: z.strictObject({ point_id: z.uuid(), full: size.full }),
    async read({ slug, signal }, { point_id, full }) {
      const item = (await thumbnails(slug, 'point', signal)).get(point_id)
      return view(item ? [item] : [], 1, full, signal)
    },
  }),
  read({
    name: 'gallery_for_edit', section: '#sala', access: 'admin',
    description: 'Citește ID-urile actuale din galerie în ordine și fotografia selectată. Folosește ids ca expected la modificare.',
    input: z.strictObject({ ...size, target: z.enum(['point', 'product']), id: z.uuid() }),
    async read({ slug, signal, board }, { target, id, index, full }) {
      const entries = target === 'point' ? (await board()).points : (await fetchMenu(slug, signal)).products
      if (!entries.some(item => item.id === id)) throw new Error('Elementul lipsește din locația aleasă.')
      return view(await editable(id, target, signal), index, full, signal)
    },
  }),
]
