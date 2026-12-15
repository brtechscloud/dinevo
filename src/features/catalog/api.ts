import { db } from '../../shared/api/supabase'
import type { Product } from '../menu/model'

const errors: Record<string, string> = {
  '23503': 'Mută produsele înainte de a șterge categoria.',
  '42501': 'Nu ai permisiunea să modifici acest meniu.',
  '22023': 'Verifică datele introduse.',
  '23514': 'Verifică datele introduse.',
  P0002: 'Elementul nu mai există. Reîncarcă meniul.',
}

async function execute(request: PromiseLike<{ error: { code: string } | null }>, duplicate?: string) {
  const { error } = await request
  if (error?.code === '23505' && duplicate) throw new Error(duplicate)
  if (error) throw new Error(errors[error.code] ?? 'Nu am putut confirma modificarea. Reîncarcă meniul.')
}

type ProductValues = Pick<Product, 'name' | 'category_id' | 'price_bani' | 'available' | 'description' | 'portion' | 'image_url'>

export function saveProduct(product: Product | undefined, values: ProductValues, removeSample: boolean) {
  // A quick price or stock update should not overwrite unrelated edits from another session.
  if (product && !removeSample && product.name === values.name && product.category_id === values.category_id
    && product.description === values.description && product.portion === values.portion
    && product.image_url === values.image_url) {
    return execute(db.from('products').update({
      ...(values.price_bani !== product.price_bani && { price_bani: values.price_bani }),
      ...(values.available !== product.available && { available: values.available }),
    }).eq('id', product.id).select('id').single())
  }
  const { name, ...fields } = values
  return execute(db.rpc('save_product', {
    product_id: product?.id ?? null,
    product_name: name,
    ...fields,
    remove_sample: removeSample,
  }), 'Există deja un produs cu acest nume în categorie.')
}

export const saveCategory = (id: string | null, name: string) =>
  execute(db.rpc('save_category', { category_id: id, category_name: name }), 'Există deja o categorie cu acest nume.')

export const renameVenue = (name: string) => execute(db.rpc('rename_menu', { venue_name: name }))
export const removeCategory = (id: string) => execute(db.rpc('delete_category', { category_id: id }))
export const removeProduct = (id: string) => execute(db.rpc('delete_product', { product_id: id }))
export const moveCategory = (id: string, direction: 1 | -1) =>
  execute(db.rpc('move_category', { category_id: id, direction }))
export const moveProduct = (id: string, direction: 1 | -1) =>
  execute(db.rpc('move_product', { product_id: id, direction }))
