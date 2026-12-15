import { z } from 'zod'
import type { Board, Point } from '../../src/shared/workspace'
import { assignVisit, closeVisit, openVisit, setVisitSize } from '../../src/features/floor/api'
import { groupedPoints, nextBookings, occupancy } from '../../src/features/floor/model'
import {
  advance, clearCart, decide, kitchenOrders, pendingOrders, recordPayment, routes, setRouting, visitBill,
} from '../../src/features/orders/api'
import { lei, methods, statusLabel, subtotal, type Submission } from '../../src/features/orders/model'
import { advance as advanceRequest } from '../../src/features/service/api'
import { read, write, type Context } from './operation'
import { reservations } from './reservations'

// PostgreSQL checks the shift under lock. Check here too, before offering a confirmation.
async function working(ctx: Context) {
  const board = await ctx.board()
  if (board.role !== 'admin' && !board.staff.some(member => member.mine && member.shift_since)) {
    throw new Error('Începe tura în această locație înainte să continui.')
  }
  return board
}

// Some RPCs take only an ID. Resolve it in the chosen location, including for a
// user who can operate several locations. Never return the visit PIN to a model.
function activeVisit(board: Board, visitId: string) {
  const point = board.points.find(p => p.visit?.id === visitId)
  if (!point?.visit) throw new Error('Verifică vizitele active din locația aleasă.')
  return { point, visit: point.visit }
}

function visitLink(ctx: Context, point: Point) {
  return ctx.origin + '/servire/' + ctx.slug + '#sala?vizita=' + point.id
}

function orderTotal(order: Submission) {
  return { ...order, total_bani: subtotal(order.items) }
}

const guests = z.int().min(1).max(200)
const station = z.enum(['kitchen', 'bar'])
const visitInput = z.strictObject({ visit_id: z.uuid() })
const maxBani = 2147483647

export const operations = [
  ...reservations(working),
  read({
    name: 'occupancy', access: 'team', section: '#sala',
    description: 'Locuri libere, ocupate sau rezervate acum, după zonă ori repartizare. Include următoarea rezervare din 24 h.',
    input: z.strictObject({
      zone: z.string().optional(), filter: z.enum(['free', 'busy', 'reserved', 'mine']).optional(),
    }),
    async read(ctx, { zone, filter }) {
      const { points, bookings, staff } = await ctx.board()
      const upcoming = nextBookings(bookings)
      const grouped = groupedPoints(points, upcoming, zone ?? '', filter ?? '', staff.find(s => s.mine)?.id)
      return [...grouped.values()].flat().map(point => {
        const { visit, ...location } = point
        const booking = upcoming.get(point.id)
        return {
          ...location, state: occupancy(point, booking).state, booking,
          visit: visit && {
            id: visit.id, party_size: visit.party_size, opened_at: visit.opened_at,
            assignee: visit.assignee, url: visitLink(ctx, point),
          },
        }
      })
    },
  }),
  write({
    name: 'open_visit', access: 'team', section: '#sala',
    description: 'Deschide o vizită fără rezervare. PIN-ul este vizibil doar în aplicație.',
    input: z.strictObject({ point_id: z.uuid(), guests_count: guests }),
    async prepare(ctx, { point_id, guests_count }) {
      const board = await working(ctx)
      const point = board.points.find(p => p.id === point_id)
      if (!point || point.visit || guests_count > point.seats) {
        throw new Error('Alege un loc liber din locație, cu suficiente locuri pentru grup.')
      }
      const booking = nextBookings(board.bookings).get(point_id)
      if (booking?.active) throw new Error('Înregistrează sosirea din Rezervări.')
      return {
        preview: { point_id, label: point.label, guests_count, booking },
        execute: async () => ({ visit_id: await openVisit(point_id, guests_count), url: visitLink(ctx, point) }),
      }
    },
  }),
  write({
    name: 'set_visit_size', access: 'team', section: '#sala',
    description: 'Actualizează numărul de persoane la o vizită activă.',
    input: z.strictObject({ visit_id: z.uuid(), guests_count: guests }),
    async prepare(ctx, { visit_id, guests_count }) {
      const { point, visit } = activeVisit(await working(ctx), visit_id)
      if (guests_count > point.seats || guests_count === visit.party_size) {
        throw new Error('Verifică numărul actual de persoane și capacitatea locului.')
      }
      return {
        preview: { visit_id, label: point.label, previous: visit.party_size, guests_count },
        execute: () => setVisitSize(visit_id, guests_count, visit.party_size),
      }
    },
  }),
  write({
    name: 'assign_visit', access: 'team', section: '#sala',
    description: 'Repartizează vizita unui ospătar în tură. Folosește member_id null pentru a elimina repartizarea.',
    input: z.strictObject({ visit_id: z.uuid(), member_id: z.uuid().nullable() }),
    async prepare(ctx, { visit_id, member_id }) {
      const board = await working(ctx)
      const { point, visit } = activeVisit(board, visit_id)
      const member = board.staff.find(s => s.id === member_id && s.shift_since)
      if (member_id && !member) throw new Error('Alege un coleg aflat în tură în locația selectată.')
      if (visit.assignee === member_id) throw new Error('Vizita are deja această repartizare.')
      return {
        preview: { visit_id, label: point.label, previous: visit.assignee, member_id, name: member?.name ?? null },
        execute: () => assignVisit(visit_id, member_id ?? ''),
      }
    },
  }),
  write({
    name: 'close_visit', access: 'team', section: '#sala',
    description: 'Închide vizita achitată, eliberează locul și încheie accesul oaspeților.',
    input: visitInput,
    async prepare(ctx, { visit_id }) {
      const board = await working(ctx)
      const { point } = activeVisit(board, visit_id)
      if (board.requests.some(r => r.point_id === point.id)) throw new Error('Încheie mai întâi cererea de servire.')
      const { cart_count, pending_count, items, bill } = await visitBill(visit_id, ctx.signal)
      if (cart_count || pending_count || items.some(i => i.status !== 'served') || bill.due_bani) {
        throw new Error('Verifică nota, coșul, comenzile în așteptare și produsele neservite înainte de închidere.')
      }
      return {
        preview: { visit_id, label: point.label, total_bani: bill.total_bani, paid_bani: bill.paid_bani },
        execute: () => closeVisit(visit_id),
      }
    },
  }),
  write({
    name: 'advance_service', access: 'team', section: '#cereri',
    description: 'Preia o cerere de servire în așteptare sau încheie o cerere preluată.',
    input: z.strictObject({ request_id: z.uuid(), next_status: z.enum(['accepted', 'done']) }),
    async prepare(ctx, { request_id, next_status }) {
      const board = await ctx.board()
      const request = board.requests.find(r => r.id === request_id)
      const expected = next_status === 'accepted' ? 'pending' : 'accepted'
      if (!request || request.status !== expected) {
        throw new Error('Reverifică starea cererii de servire din locație.')
      }
      if (next_status === 'done' && !request.mine && board.role !== 'admin') {
        throw new Error('Cererea a fost preluată de un coleg.')
      }
      return { preview: { request, next_status }, execute: () => advanceRequest(request) }
    },
  }),
  read({
    name: 'order_options', access: 'public', section: '/m/:slug',
    description: 'Stația și opțiunile fiecărui produs, cu ID-urile pentru coș și suplimentele în bani.',
    input: z.strictObject({}),
    read: ctx => routes(ctx.slug, ctx.signal),
  }),
  write({
    name: 'set_routing', access: 'admin', section: '#preparare',
    description: 'Înlocuiește stația și lista completă de opțiuni a unui produs. Păstrează ID-urile existente, omite-le la adăugare.',
    input: z.strictObject({
      product_id: z.uuid(), station,
      modifiers: z.array(z.strictObject({
        id: z.uuid().optional(), name: z.string().trim().min(1).max(60), price_bani: z.int().min(0).max(999999),
      })).max(30),
    }),
    async prepare(ctx, input) {
      const current = (await routes(ctx.slug, ctx.signal)).find(product => product.id === input.product_id)
      if (!current || input.modifiers.some(m => m.id && !current.modifiers.some(o => o.id === m.id))) {
        throw new Error('Verifică produsul și opțiunile în meniul locației.')
      }
      const names = new Set(input.modifiers.map(m => m.name.toLocaleLowerCase('ro-RO')))
      const ids = input.modifiers.flatMap(m => m.id ? [m.id] : [])
      if (names.size !== input.modifiers.length || new Set(ids).size !== ids.length) {
        throw new Error('Păstrează fiecare opțiune o singură dată, cu un nume distinct.')
      }
      return {
        preview: { current, replacement: input },
        execute: () => setRouting(input.product_id, input.station, input.modifiers),
      }
    },
  }),
  read({
    name: 'pending_orders', access: 'team', section: '#comenzi',
    description: 'Comenzile oaspeților în așteptarea deciziei, cu totalurile în bani.',
    input: z.strictObject({}),
    async read(ctx) {
      return (await pendingOrders(ctx.slug, ctx.signal)).map(orderTotal)
    },
  }),
  write({
    name: 'decide_order', access: 'team', section: '#comenzi',
    description: 'Acceptă o comandă pentru preparare, consum din stoc și notă, sau refuză motivat.',
    input: z.strictObject({ order_id: z.uuid(), accept: z.boolean(), reason: z.string().trim().max(200).optional() }),
    async prepare(ctx, { order_id, accept, reason }) {
      await working(ctx)
      if (!accept && !reason) throw new Error('Explică motivul refuzului.')
      if (accept && reason) throw new Error('Elimină motivul de refuz înainte de acceptare.')
      const order = (await pendingOrders(ctx.slug, ctx.signal)).find(row => row.id === order_id)
      if (!order) throw new Error('Comanda nu este în așteptare în această locație.')
      return {
        preview: { order: orderTotal(order), accept, reason },
        execute: () => decide(order_id, accept, reason ?? ''),
      }
    },
  }),
  read({
    name: 'kitchen_orders', access: 'team', section: '#bucatarie',
    description: 'Produse la bucătărie și bar, filtrabile după stație și etapă. Implicit exclude produsele servite.',
    input: z.strictObject({
      station: station.optional(), status: z.enum(['queued', 'preparing', 'ready', 'served']).optional(),
    }),
    async read(ctx, { station, status }) {
      return (await kitchenOrders(ctx.slug, ctx.signal)).filter(item =>
        (!station || item.station === station) && (status ? item.status === status : item.status !== 'served'))
    },
  }),
  write({
    name: 'advance_item', access: 'team', section: '#bucatarie',
    description: 'Avansează un produs cu o singură etapă din queued în preparing, apoi ready și served.',
    input: z.strictObject({ item_id: z.uuid(), next_status: z.enum(['preparing', 'ready', 'served']) }),
    async prepare(ctx, { item_id, next_status }) {
      await working(ctx)
      const item = (await kitchenOrders(ctx.slug, ctx.signal)).find(row => row.id === item_id)
      const previous = { preparing: 'queued', ready: 'preparing', served: 'ready' }
      if (!item || item.status !== previous[next_status]) throw new Error('Verifică starea curentă la stație.')
      return {
        preview: { item, next_status, label: statusLabel[next_status] },
        execute: () => advance(item_id, next_status),
      }
    },
  }),
  read({
    name: 'visit_bill', access: 'team', section: '#note',
    description: 'Nota unei vizite active, încasările, soldul în bani și numărul comenzilor neconfirmate și al liniilor din coș.',
    input: visitInput,
    async read(ctx, { visit_id }) {
      const { point } = activeVisit(await ctx.board(), visit_id)
      return { visit_id, label: point.label, ...await visitBill(visit_id, ctx.signal) }
    },
  }),
  write({
    name: 'record_payment', access: 'team', section: '#note',
    description: 'Înregistrează o singură încasare manuală, fără procesarea cardului. Alege suma în bani, tot restul sau o parte egală din sold.',
    input: z.strictObject({
      visit_id: z.uuid(), method: z.enum(['cash', 'card', 'room']),
      amount_bani: z.union([z.int().min(1).max(maxBani), z.literal('rest'), z.strictObject({ parts: z.int().min(2) })]),
      tip_bani: z.int().min(0).max(maxBani).optional(),
    }),
    async prepare(ctx, { visit_id, method, amount_bani, tip_bani = 0 }) {
      const { point } = activeVisit(await working(ctx), visit_id)
      if (method === 'room' && point.kind !== 'room') throw new Error('Alege numerar sau card la masă ori la bar.')
      const { bill } = await visitBill(visit_id, ctx.signal)
      const due = bill.due_bani
      const parts = typeof amount_bani === 'object' ? amount_bani.parts : undefined
      const amount = typeof amount_bani === 'number' ? amount_bani : Math.ceil(due / (parts ?? 1))
      if ((parts && parts > due) || amount <= 0 || amount > due || amount > maxBani) {
        throw new Error('Verifică suma și împărțirea notei. Rest de plată ' + lei(due) + '.')
      }
      return {
        preview: {
          visit_id, label: point.label, method: methods[method], due_bani: due, parts,
          amount_bani: amount, tip_bani, collected: lei(amount + tip_bani), remaining_bani: due - amount,
        },
        execute: async () => {
          await recordPayment({ visit_id, method, amount_bani: amount, tip_bani, request_id: ctx.requestId })
          return { visit_id, recorded_bani: amount, tip_bani }
        },
      }
    },
  }),
  write({
    name: 'clear_visit_cart', access: 'team', section: '#note',
    description: 'Elimină toate produsele netrimise de toți oaspeții vizitei. Păstrează comenzile trimise și încasările.',
    input: visitInput,
    async prepare(ctx, { visit_id }) {
      const { point } = activeVisit(await working(ctx), visit_id)
      const { cart_count } = await visitBill(visit_id, ctx.signal)
      if (!cart_count) throw new Error('Coșul este deja gol.')
      return {
        preview: { visit_id, label: point.label, cart_count, efect: 'Se golesc coșurile tuturor oaspeților vizitei.' },
        execute: () => clearCart(visit_id),
      }
    },
  }),
]
