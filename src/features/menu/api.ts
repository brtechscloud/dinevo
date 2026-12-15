import { db } from '../../shared/api/supabase'

export async function fetchAvailability(slug: string, signal: AbortSignal) {
  const { data, error } = await db.rpc('menu_availability', { venue_slug: slug }).abortSignal(signal)
  if (error) throw new Error('Nu am putut verifica disponibilitatea produselor.')
  return new Map(data.map(row => [row.product_id, row.available] as const))
}

export async function fetchMenu(slug: string, signal: AbortSignal) {
  const menu = db.from('menus')
    .select(`id, name, slug, revision, categories(id, name, position),
      products(id, category_id, category, position, name, description, portion, price_bani, available, auto_stock, sample_image, image_url)`)
    .eq('slug', slug)
    .order('position', { referencedTable: 'categories' })
    .order('position', { referencedTable: 'products' })
    .abortSignal(signal)
    .maybeSingle()
  const [{ data, error }, availability] = await Promise.all([menu, fetchAvailability(slug, signal)])
  if (error) throw new Error('Meniul nu a putut fi încărcat.')
  if (!data) throw new Error('Meniul nu există la această adresă.')
  const rank = new Map(data.categories.map(({ id, position }) => [id, position]))
  data.products.sort((a, b) => rank.get(a.category_id)! - rank.get(b.category_id)! || a.position - b.position)
  // Keep the manual setting independent from the status seen by customers.
  const products = data.products.map(product => ({
    ...product,
    manual_available: product.available,
    available: product.available && availability.get(product.id) === true,
  }))
  return { ...data, products }
}
