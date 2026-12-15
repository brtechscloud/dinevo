import { z } from 'zod'
import * as inventory from '../../src/features/inventory/api'
import {
  stockReason, totalCost, type IngredientIndex, type Overview, type Part,
} from '../../src/features/inventory/model'
import { read, write, type Context } from './operation'

const access = { access: 'admin', section: '#stoc' } as const
const quantity = z.number().min(0).max(999999.999).multipleOf(0.001)
const price = z.int().min(0).max(99999999)
const part = z.strictObject({ ingredient_id: z.uuid(), quantity: quantity.positive() })
const load = ({ slug, signal }: Context) => inventory.overview(slug, signal)
const index = (data: Overview): IngredientIndex => new Map(data.ingredients.map(item => [item.id, item]))

function ingredient(items: IngredientIndex, id: string) {
  const item = items.get(id)
  if (!item) throw new Error('Verifică ingredientele locației în stock_overview.')
  return { name: item.name, unit: item.unit }
}

function detail(items: IngredientIndex, lines: Part[]) {
  if (new Set(lines.map(line => line.ingredient_id)).size !== lines.length) {
    throw new Error('Păstrează o singură linie pentru fiecare ingredient.')
  }
  return {
    lines: lines.map(line => ({ ...line, ...ingredient(items, line.ingredient_id) })),
    total_bani: totalCost(lines, items),
  }
}

function product(data: Overview, id: string) {
  const dish = data.products.find(p => p.id === id)
  if (!dish) throw new Error('Verifică produsele locației în stock_overview.')
  return dish
}

export const operations = [
  read({
    ...access, name: 'stock_overview',
    description: 'Stoc și praguri, costuri pe porție și disponibilitate, aprovizionări sau ultimele 100 de facturi ori mișcări. Costuri în bani, cantități în unitatea ingredientului.',
    input: z.strictObject({
      section: z.enum(['ingredients', 'products', 'purchases', 'invoices', 'moves']).default('ingredients'),
      page_index: z.int().min(0).max(2147483647).default(0), page_size: z.int().min(1).max(25).default(25),
    }),
    async read(ctx, { section, page_index, page_size }) {
      const data = await load(ctx)
      const items = index(data)
      const rows = data[section]
      const page = { revision: data.revision, page_index, page_size, total_rows: rows.length, section }
      const start = page_index * page_size
      const end = start + page_size
      switch (section) {
        case 'products':
          return { ...page, products: data.products.slice(start, end).map(p => ({
            ...p, recipe: detail(items, p.recipe), reason: stockReason(p, items),
          })) }
        case 'purchases':
        case 'invoices':
          return { ...page, [section]: data[section].slice(start, end).map(row => ({
            ...row, ...detail(items, row.lines),
          })) }
        case 'moves':
          return { ...page, moves: data.moves.slice(start, end).map(m => ({
            ...m, ...ingredient(items, m.ingredient_id),
          })) }
        case 'ingredients':
          return { ...page, low_count: data.ingredients.filter(i => i.stock <= i.minimum).length,
            ingredients: data.ingredients.slice(start, end) }
      }
    },
  }),
  write({
    ...access, name: 'add_ingredient',
    description: 'Adaugă un ingredient cu unitate, stoc inițial, prag minim și opțional cost în bani pe unitate.',
    input: z.strictObject({
      item_name: z.string().trim().min(1).max(80), unit_code: z.enum(['kg', 'l', 'buc']),
      opening_qty: quantity.default(0), min_qty: quantity.default(0), initial_unit_bani: price.optional(),
    }),
    async prepare(ctx, values) {
      const { item_name, unit_code, opening_qty, min_qty, initial_unit_bani } = values
      const existing = (await load(ctx)).ingredients.find(i => i.name.toLowerCase() === item_name.toLowerCase())
      if (existing) return { preview: { status: 'Ingredient existent', ingredient: existing } }
      return {
        preview: values,
        execute: () => inventory.addIngredient(ctx.slug, item_name, unit_code, opening_qty, min_qty, initial_unit_bani),
      }
    },
  }),
  write({
    ...access, name: 'count_stock',
    description: 'Înregistrează soldul numărat, nu diferența. Preia expected_stock din stock_overview. Pragul rămâne neschimbat dacă lipsește.',
    input: z.strictObject({
      ingredient_id: z.uuid(), expected_stock: z.number(), counted_qty: quantity,
      min_qty: quantity.optional(), reason: z.string().trim().min(1).max(100),
    }),
    async prepare(ctx, { ingredient_id, expected_stock, counted_qty, min_qty, reason }) {
      const item = index(await load(ctx)).get(ingredient_id)
      if (!item || item.stock !== expected_stock) throw new Error('Verifică soldul actual în stock_overview.')
      const minimum = min_qty ?? item.minimum
      return {
        preview: { ingredient: item, counted_qty, minimum, reason },
        execute: () => inventory.countStock(ctx.slug, item, counted_qty, minimum, reason, ctx.requestId),
      }
    },
  }),
  write({
    ...access, name: 'set_recipe',
    description: 'Înlocuiește rețeta unei porții. Folosește unitățile din stock_overview și o listă goală numai pentru eliminarea rețetei.',
    input: z.strictObject({ product_id: z.uuid(), lines: z.array(part).max(100) }),
    async prepare(ctx, { product_id, lines }) {
      const data = await load(ctx)
      const dish = product(data, product_id)
      if (!dish.recipe.length && !lines.length) throw new Error('Adaugă cel puțin un ingredient.')
      const items = index(data)
      return {
        preview: {
          product_id, name: dish.name, category: dish.category,
          before: detail(items, dish.recipe), after: lines.length ? detail(items, lines) : 'Elimină rețeta',
        },
        execute: () => inventory.setRecipe(ctx.slug, product_id, lines),
      }
    },
  }),
  write({
    ...access, name: 'set_auto_stock',
    description: 'Activează sau dezactivează verificarea automată a stocului pe rețetă. Oprirea manuală are prioritate.',
    input: z.strictObject({ product_id: z.uuid(), enabled: z.boolean(), expected_revision: z.uuid() }),
    async prepare(ctx, { product_id, enabled, expected_revision }) {
      const data = await load(ctx)
      const dish = product(data, product_id)
      if (data.revision !== expected_revision) throw new Error('Recitește versiunea meniului în stock_overview.')
      if (enabled && !dish.recipe.length) throw new Error('Definește mai întâi rețeta produsului.')
      return {
        preview: { product_id, name: dish.name, category: dish.category, previous: dish.auto_stock, enabled },
        execute: () => inventory.setAutoStock(ctx.slug, product_id, expected_revision, enabled),
      }
    },
  }),
  write({
    ...access, name: 'create_purchase',
    description: 'Înregistrează intern o comandă de aprovizionare, fără trimitere la furnizor. Stocul se actualizează doar la recepție.',
    input: z.strictObject({
      supplier_name: z.string().trim().min(1).max(100),
      lines: z.array(part.extend({ unit_bani: price })).min(1).max(100),
    }),
    async prepare(ctx, { supplier_name, lines }) {
      const data = await load(ctx)
      // The purchase RPC has no request ID. Include existing matches so a second
      // confirmation sees any identical order created since the first preview.
      const matches = data.purchases.filter(p =>
        p.status === 'open' && p.supplier.toLowerCase() === supplier_name.toLowerCase()
        && p.lines.length === lines.length && p.lines.every(a => lines.some(b =>
          a.ingredient_id === b.ingredient_id && a.quantity === b.quantity && a.unit_bani === b.unit_bani)))
      return {
        preview: {
          supplier_name, ...detail(index(data), lines),
          identical_open_orders: matches.map(p => ({ id: p.id, created_at: p.created_at })),
          warning: matches.length ? 'Există deja o comandă identică deschisă. Confirmă doar pentru o comandă nouă.' : undefined,
        },
        execute: () => inventory.purchase(ctx.slug, supplier_name, lines),
      }
    },
  }),
  write({
    ...access, name: 'resolve_purchase',
    description: 'Recepționează integral o aprovizionare (receive=true, actualizează stocul și costurile) sau o anulează (false).',
    input: z.strictObject({ purchase_id: z.uuid(), receive: z.boolean() }),
    async prepare(ctx, { purchase_id, receive }) {
      const data = await load(ctx)
      const order = data.purchases.find(p => p.id === purchase_id && p.status === 'open')
      if (!order) throw new Error('Alege o comandă de aprovizionare deschisă în locația curentă.')
      return {
        preview: { action: receive ? 'Recepție integrală' : 'Anulare', ...order, ...detail(index(data), order.lines) },
        execute: () => inventory.resolve(ctx.slug, purchase_id, receive),
      }
    },
  }),
]
