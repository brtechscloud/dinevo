import { z } from 'zod'
import { listCustomers, orderHistory, saveCustomer, venueReport } from '../../src/features/insights/api'
import { profitability } from '../../src/features/insights/model'
import { readDay, sendDelivery } from '../../src/features/integrations/api'
import { newLine, readDelivery, today, total, zone } from '../../src/features/integrations/model'
import { fetchMenu } from '../../src/features/menu/api'
import { read, write, type Context } from './operation'
import { operations as stock } from './stock'

const clients = { access: 'admin', section: '#clienti' } as const
const integrations = { access: 'admin', section: '#integrari' } as const
const page = z.int().min(0).max(2147483647).default(0)
const ref = z.string().regex(/^[a-f0-9]{64}$/).describe('Referința completă din customers la această locație.')

// The directory searches by the displayed prefix. Always match the full scoped reference.
async function customer({ slug, signal }: Context, reference: string) {
  const matches = await listCustomers(slug, reference.slice(0, 8), 0, signal)
  const found = matches.find(row => row.ref === reference)
  if (!found) throw new Error('Verifică fișa în lista clienților locației.')
  return found
}

const partnerField = z.string().trim().min(1).max(40)
const order = z.strictObject({
  source: partnerField, reference: partnerField,
  items: z.array(z.strictObject({
    product_id: z.uuid(), unit_bani: z.int().min(1).max(999999),
    quantity: z.int().min(1).max(99), note: z.string().max(100).optional(),
  })).min(1).max(20),
})

async function choices(ctx: Context) {
  const [board, menu] = await Promise.all([ctx.board(), fetchMenu(ctx.slug, ctx.signal)])
  const points = board.points.filter(p => p.kind !== 'room' && !p.visit)
    .map(({ id, label, zone }) => ({ id, label, zone }))
  const products = menu.products.filter(p => p.available)
  return { points, products }
}

export const operations = [
  ...stock,
  read({
    ...clients, name: 'customers',
    description: 'Caută în lista clienților după nume, cod sau ultimul loc. 25 de fișe pe pagină, începând de la zero.',
    input: z.strictObject({ search_term: z.string().trim().max(80).default(''), page_index: page }),
    async read({ slug, signal }, { search_term, page_index }) {
      const rows = await listCustomers(slug, search_term, page_index, signal)
      return rows.map(({ preferences: _private, ...summary }) => summary)
    },
  }),
  read({
    ...clients, name: 'customer_history',
    description: 'Deschide fișa clientului cu preferințe, puncte și istoricul comenzilor. Zece comenzi pe pagină, de la zero.',
    input: z.strictObject({ customer_ref: ref, page_index: page }),
    async read(ctx, { customer_ref, page_index }) {
      const profile = await customer(ctx, customer_ref)
      const orders = await orderHistory(ctx.slug, customer_ref, page_index, ctx.signal)
      return { profile, orders }
    },
  }),
  write({
    ...clients, name: 'save_customer',
    description: 'Actualizează numele în local, preferințele sau punctele folosite pentru recompensa deja acordată. Nota rămâne neschimbată. Câmpurile omise se păstrează.',
    input: z.strictObject({
      customer_ref: ref, expected_revision: z.int().nonnegative(),
      display_name: z.string().trim().max(60).optional(), notes: z.string().trim().max(500).optional(),
      spend_points: z.int().min(0).max(2147483647).default(0),
    }),
    async prepare(ctx, { customer_ref, expected_revision, display_name, notes, spend_points }) {
      const current = await customer(ctx, customer_ref)
      if (current.revision !== expected_revision) throw new Error('Fișa s-a schimbat. Recitește customer_history.')
      if (spend_points > current.available_points) throw new Error('Puncte insuficiente. Verifică soldul.')
      const nickname = display_name ?? current.nickname
      const preferences = notes ?? current.preferences
      if (nickname === current.nickname && preferences === current.preferences && !spend_points) {
        throw new Error('Fișa clientului nu are modificări.')
      }
      return {
        preview: {
          customer_ref, nickname, preferences, spend_points,
          previous_points: current.available_points, remaining_points: current.available_points - spend_points,
        },
        execute: () => saveCustomer(ctx.slug, current, nickname, preferences, spend_points),
      }
    },
  }),
  read({
    access: 'admin', section: '#rapoarte', name: 'venue_insights',
    description: 'Vizite închise, încasări, bacșișuri, bon mediu, marjă după ingrediente, vânzări și timpi per produs și angajat. Marja exclude porțiile fără cost cunoscut.',
    input: z.strictObject({ span_days: z.literal([1, 7, 30, 90]).default(7) }),
    async read({ slug, signal }, { span_days }) {
      const report = await venueReport(slug, span_days, signal)
      return {
        span_days, time_zone: zone, units: 'Sume în bani, durate medii în secunde.',
        average_bani: report.visits ? Math.round(report.paid / report.visits) : null,
        ...profitability(report.products), ...report,
      }
    },
  }),
  read({
    ...integrations, name: 'integration_day',
    description: 'Afișează livrările și totalurile fără bacșiș sau exportă JSON POS (note închise) ori PMS (încasări pe cameră). Implicit astăzi, ora României. Fără trimitere externă.',
    input: z.strictObject({
      business_day: z.iso.date().optional(), view: z.enum(['summary', 'pos', 'pms']).default('summary'),
    }),
    async read({ slug, signal }, { business_day = today(), view }) {
      if (business_day > today()) throw new Error('Alege o zi până astăzi inclusiv.')
      const data = await readDay(slug, business_day, signal)
      const header = { venue: slug, business_day, time_zone: zone, currency: 'RON' }
      if (view !== 'summary') return { ...header, [view]: data[view] }
      return {
        ...header, deliveries: data.deliveries,
        pos_bani: data.pos.reduce((sum, bill) =>
          sum + bill.items.reduce((s, item) => s + item.quantity * item.unit_bani, 0), 0),
        pms_bani: data.pms.reduce((sum, payment) => sum + payment.amount_bani, 0),
      }
    },
  }),
  read({
    ...integrations, name: 'delivery_options',
    description: 'Listează punctele de ridicare libere, produsele disponibile cu preț în bani și modelul de import JSON.',
    input: z.strictObject({}),
    async read(ctx) {
      const { points, products } = await choices(ctx)
      return {
        points,
        products: products.map(p => ({ product_id: p.id, name: p.name, category: p.category, unit_bani: p.price_bani })),
        template: { source: '', reference: '', items: products.length ? [newLine(products[0])] : [] },
      }
    },
  }),
  write({
    ...integrations, name: 'import_delivery',
    description: 'Importă o livrare deja confirmată din delivery sau dintr-un fișier JSON de maximum 64 KiB. Deschide vizita, trimite direct la preparare, consumă stoc și adaugă pe notă.',
    input: z.strictObject({
      point_id: z.uuid(), delivery: order.optional(), file: z.string().min(1).optional(),
    }),
    async prepare(ctx, { point_id, delivery, file }) {
      if (!!delivery === !!file) throw new Error('Alege o singură sursă, delivery sau file.')
      const { points, products } = await choices(ctx)
      const point = points.find(p => p.id === point_id)
      if (!point) throw new Error('Alege o masă liberă sau un loc liber la bar din delivery_options.')
      const source = file ? await ctx.file(file) : new File([JSON.stringify(delivery)], 'livrare.json')
      const checked = await readDelivery(source, products).catch(error => {
        if (error instanceof SyntaxError) throw new Error('Verifică formatul JSON al comenzii.')
        throw error
      })
      const draft = order.parse(checked)
      const items = draft.items.map(i => ({ ...i, name: products.find(p => p.id === i.product_id)?.name }))
      return {
        preview: {
          point, ...draft, items, total_bani: total(draft.items),
          effect: 'Deschide vizita, trimite direct la preparare, consumă stoc și adaugă pe notă.',
        },
        execute: () => sendDelivery(ctx.slug, point.id, draft),
      }
    },
  }),
]
