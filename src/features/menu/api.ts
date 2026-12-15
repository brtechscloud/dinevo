import { db } from '../../shared/api/supabase'
import type { Menu } from './model'

export async function fetchMenu(slug: string, signal: AbortSignal): Promise<Menu> {
  const { data, error } = await db.from('menus')
    .select(`id, name, slug, categories(id, name, position),
      products(id, category_id, category, position, name, description, portion, price_bani, available, sample_image, image_url)`)
    .eq('slug', slug)
    .order('position', { referencedTable: 'categories' })
    .order('position', { referencedTable: 'products' })
    .abortSignal(signal)
    .maybeSingle()
  if (error) throw new Error('Meniul nu a putut fi încărcat.')
  if (!data) throw new Error('Meniul nu există la această adresă.')
  const rank = new Map(data.categories.map(({ id, position }) => [id, position]))
  data.products.sort((a, b) => rank.get(a.category_id)! - rank.get(b.category_id)! || a.position - b.position)
  return data
}
