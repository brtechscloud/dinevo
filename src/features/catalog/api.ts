import { db } from '../../shared/api/supabase'
import type { Json } from '../../shared/api/database.types'
import type { Menu, Product } from '../menu/model'

const errors: Record<string, string> = {
  '23503': 'Mută produsele înainte de a șterge categoria.',
  '42501': 'Nu ai permisiunea să modifici acest meniu.',
  '22023': 'Verifică datele introduse.',
  '23514': 'Verifică datele introduse.',
}

export class RefreshRequired extends Error {}

type WriteRequest = {
  abortSignal: (signal: AbortSignal) => PromiseLike<{ error: { code: string } | null }>
}

async function execute(request: WriteRequest, duplicate?: string) {
  const unknown = 'Nu am primit confirmarea. Verifică meniul înainte să încerci din nou.'
  const { error } = await Promise.resolve(request.abortSignal(AbortSignal.timeout(15000)))
    .catch(() => { throw new RefreshRequired(unknown) })
  if (!error) return
  if (error.code === '23505' && duplicate) throw new Error(duplicate)
  if (error.code === 'PT409') {
    throw new RefreshRequired('Meniul s-a schimbat între timp. Modificarea ta nu a fost salvată.')
  }
  if (error.code === 'PT404' || error.code === 'P0002') {
    throw new RefreshRequired('Elementul nu mai este disponibil în acest meniu.')
  }
  if (errors[error.code]) throw new Error(errors[error.code])
  throw new RefreshRequired(unknown)
}

type ProductValues = Pick<Product, 'name' | 'category_id' | 'price_bani' | 'manual_available' | 'description' | 'portion' | 'image_url'>

// Bind every write to the snapshot the owner reviewed, including price-only edits.
export function catalogFor(expected_revision: Menu['revision']) {
  return {
    saveProduct(product: Product | undefined, values: ProductValues, removeSample: boolean, media_change?: Json) {
      const { name, image_url, manual_available, ...fields } = values
      return execute(db.rpc('save_product_with_photo', {
        expected_revision,
        product_id: product?.id,
        product_name: name,
        available: manual_available,
        media_change,
        ...fields,
        image_url: image_url ?? undefined,
        remove_sample: removeSample,
      }), 'Există deja un produs cu acest nume în categorie.')
    },
    saveCategory: (id: string | undefined, name: string) =>
      execute(db.rpc('save_category', { expected_revision, category_id: id, category_name: name }),
        'Există deja o categorie cu acest nume.'),
    renameVenue: (name: string) => execute(db.rpc('rename_menu', { expected_revision, venue_name: name })),
    removeCategory: (id: string) => execute(db.rpc('delete_category', { expected_revision, category_id: id })),
    removeProduct: (id: string) => execute(db.rpc('delete_product', { expected_revision, product_id: id })),
    moveCategory: (id: string, direction: 1 | -1) =>
      execute(db.rpc('move_category', { expected_revision, category_id: id, direction })),
    moveProduct: (id: string, direction: 1 | -1) =>
      execute(db.rpc('move_product', { expected_revision, product_id: id, direction })),
  }
}
