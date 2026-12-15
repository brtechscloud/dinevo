import { z } from 'zod'
import { catalogFor } from '../../src/features/catalog/api'
import { fetchMenu } from '../../src/features/menu/api'
import { asLei, filterProducts } from '../../src/features/menu/model'
import { galleryInput, mediaOperations, prepareGallery, savedPhotos } from './media'
import { read, write, type Context } from './operation'
import { planOperations } from './plan'

const editor = { access: 'admin', section: '/admin/:slug' } as const
const expected_revision = z.uuid().describe('Versiunea revision din ultima citire menu, inclusiv la creare.')

async function catalog(ctx: Context, revision: string) {
  const menu = await fetchMenu(ctx.slug, ctx.signal)
  if (menu.revision !== revision) throw new Error('Meniul s-a schimbat. Recitește menu și verifică modificările.')
  return { menu, api: catalogFor(revision) }
}

function lookup<T extends { id: string }>(list: T[], id: string) {
  const entry = list.find(item => item.id === id)
  if (!entry) throw new Error('Elementul lipsește din meniul ales. Recitește menu.')
  return entry
}

const productFields = {
  product_id: z.uuid().optional(),
  category_id: z.uuid().optional(),
  name: z.string().trim().min(1).max(100).optional(),
  price_bani: z.int().min(1).max(999999).optional(),
  portion: z.string().trim().max(40).optional(),
  description: z.string().trim().max(500).optional(),
  manual_available: z.boolean().optional(),
  image_url: z.url({ protocol: /^https$/ }).max(2048).nullable().optional().describe('URL HTTPS de rezervă. null îl șterge.'),
  remove_sample: z.boolean().default(false),
  gallery: galleryInput(1).optional(),
}

export const operations = [
  read({
    name: 'menu', access: 'public', section: '/m/:slug',
    description: 'Meniu, versiune pentru editare, categorii, prețuri și disponibilitate efectivă. Căutare fără diacritice.',
    input: z.strictObject({ category_id: z.uuid().optional(), query: z.string().max(500).default('') }),
    async read({ slug, signal }, { category_id, query }) {
      const menu = await fetchMenu(slug, signal)
      if (category_id) lookup(menu.categories, category_id)
      const products = filterProducts(menu.products, category_id, query)
      return { ...menu, products: products.map(item => ({ ...item, price_lei: asLei(item.price_bani) })) }
    },
  }),
  write({
    ...editor, name: 'rename_menu', description: 'Redenumește localul. Adresa meniului rămâne aceeași.',
    input: z.strictObject({ expected_revision, name: z.string().trim().min(1).max(80) }),
    async prepare(ctx, { expected_revision, name }) {
      const { menu, api } = await catalog(ctx, expected_revision)
      if (name === menu.name) return { preview: { status: 'Localul are deja acest nume.' } }
      return { preview: { before: menu.name, after: name, expected_revision }, execute: () => api.renameVenue(name) }
    },
  }),
  write({
    ...editor, name: 'save_category', description: 'Adaugă o categorie sau redenumește categoria indicată prin category_id.',
    input: z.strictObject({ expected_revision, category_id: z.uuid().optional(), name: z.string().trim().min(1).max(50) }),
    async prepare(ctx, { expected_revision, category_id, name }) {
      const { menu, api } = await catalog(ctx, expected_revision)
      const before = category_id ? lookup(menu.categories, category_id) : null
      if (name === before?.name) return { preview: { status: 'Categoria are deja acest nume.' } }
      return { preview: { before, after: name, expected_revision }, execute: () => api.saveCategory(category_id, name) }
    },
  }),
  write({
    ...editor, name: 'save_product',
    description: 'Creează cu name, category_id și price_bani sau modifică doar câmpurile dorite cu product_id. 100 bani = 1 leu. Fotografia încărcată e publică.',
    input: z.strictObject({ expected_revision, ...productFields }),
    async prepare(ctx, input) {
      const { expected_revision, product_id, gallery, remove_sample } = input
      const { menu, api } = await catalog(ctx, expected_revision)
      const before = product_id ? lookup(menu.products, product_id) : undefined
      const category_id = input.category_id ?? before?.category_id
      const name = input.name ?? before?.name
      const price_bani = input.price_bani ?? before?.price_bani
      if (!name || !category_id || !price_bani) throw new Error('Pentru un produs nou alege numele, categoria și prețul în bani.')
      const category = lookup(menu.categories, category_id)
      const image_url = input.image_url === undefined ? before?.image_url ?? null : input.image_url
      if (image_url && (new URL(image_url).username || new URL(image_url).password)) {
        throw new Error('Folosește o adresă HTTPS fără date de autentificare.')
      }
      const values = {
        category_id, name, price_bani, image_url,
        manual_available: input.manual_available ?? before?.manual_available ?? true,
        description: input.description ?? before?.description ?? '',
        portion: input.portion ?? before?.portion ?? '',
      }
      const media = await prepareGallery(ctx, 'product', product_id, gallery)
      const fields = Object.keys(values) as (keyof typeof values)[]
      if (before && !media.change && !(remove_sample && before.sample_image != null)
        && fields.every(key => before[key] === values[key])) {
        return { preview: { status: 'Produsul are deja valorile cerute.', before } }
      }
      return {
        preview: { before, after: { ...values, category: category.name, price_lei: asLei(price_bani), remove_sample },
          gallery: media.preview, expected_revision },
        execute: () => api.saveProduct(before, values, remove_sample, media.change),
      }
    },
  }),
  write({
    ...editor, name: 'organize_menu',
    description: 'Mută cu o poziție mai sus sau mai jos o categorie sau un produs din categoria sa. Poate șterge produsul sau categoria goală.',
    input: z.strictObject({
      expected_revision, target: z.enum(['product', 'category']), id: z.uuid(), action: z.enum(['up', 'down', 'delete']),
    }),
    async prepare(ctx, { expected_revision, id, action, target }) {
      const { menu, api } = await catalog(ctx, expected_revision)
      const product = target === 'product' ? lookup(menu.products, id) : undefined
      const before = product ?? lookup(menu.categories, id)
      const preview = { expected_revision, action, target, before }
      if (action === 'delete') {
        if (!product && menu.products.some(item => item.category_id === id)) throw new Error('Mută produsele înainte de a șterge categoria.')
        const removedPhotos = product ? await savedPhotos(ctx, 'product', id) : []
        return { preview: { ...preview, removedPhotos }, execute: () => product ? api.removeProduct(id) : api.removeCategory(id) }
      }
      const entries = product ? menu.products.filter(item => item.category_id === product.category_id) : menu.categories
      const direction = action === 'up' ? -1 : 1
      const neighbor = entries[entries.findIndex(item => item.id === id) + direction]
      if (!neighbor) throw new Error('Poziția aleasă depășește lista.')
      return { preview: { ...preview, swap_with: neighbor.name },
        execute: () => product ? api.moveProduct(id, direction) : api.moveCategory(id, direction) }
    },
  }),
  ...mediaOperations,
  ...planOperations,
]
