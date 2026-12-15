import { createHash } from 'node:crypto'
import { z } from 'zod'
import * as booking from '../../src/features/booking/api'
import { defaultEnd, localNow } from '../../src/features/booking/time'
import { fetchPoint, fetchStatus, requestService } from '../../src/features/guest/api'
import { fetchMenu } from '../../src/features/menu/api'
import * as ordering from '../../src/features/ordering/api'
import { lei, subtotal } from '../../src/features/orders/model'
import { newId } from '../../src/shared/id'
import { read, write, type Context } from './operation'

const guest = { access: 'public', section: '/m/:slug' } as const
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d)?$/)
const interval = z.strictObject({
  point_kind: z.enum(['table', 'bar', 'room']),
  space_id: z.uuid().nullable().optional().describe('Din reservation_options. null pentru locurile în afara planului.'),
  guests_count: z.int().min(1).max(200),
  starts_at: localDate.describe('Ora Bucureștiului YYYY-MM-DDTHH:mm. Pentru camere YYYY-MM-DD, sosire la 15:00.'),
  ends_at: localDate.optional().describe('Implicit două ore. La cazare plecarea este la 11:00, implicit după o noapte.'),
})

async function search(ctx: Context, input: z.infer<typeof interval>): Promise<booking.Search> {
  const { point_kind, space_id, guests_count } = input
  const options = (await booking.getOptions(ctx.slug, ctx.signal)).filter(option =>
    option.kind === point_kind && (space_id === undefined || option.space_id === space_id))
  if (options.length > 1) throw new Error('Alege explicit spațiul din reservation_options.')
  const option = options[0]
  if (!option || guests_count > option.capacity) throw new Error('Verifică spațiul și capacitatea din reservation_options.')
  const room = point_kind === 'room'
  const starts_at = input.starts_at.length === 10 && room ? input.starts_at + 'T15:00' : input.starts_at
  const ends_at = input.ends_at?.length === 10 && room ? input.ends_at + 'T11:00' : input.ends_at ?? defaultEnd(starts_at, point_kind)
  if (room && (!starts_at.endsWith('T15:00') || !ends_at.endsWith('T11:00'))) {
    throw new Error('Pentru camere alege zilele de sosire și plecare. Orele sunt 15:00 și 11:00.')
  }
  if (starts_at.length !== 16 || ends_at.length !== 16 || starts_at < localNow() || ends_at <= starts_at) {
    throw new Error('Alege un interval viitor, în ora Bucureștiului.')
  }
  return { option, starts_at, ends_at, guests_count }
}

// Keys never leave the session. A reservation reference only indexes this location's memory.
const bookingPrefix = 'booking:'
const reference = z.uuid().describe('Referința din reservation_status, în sesiunea curentă.')

function trackingKey(ctx: Context, ref: string) {
  const key = ctx.memory.get(bookingPrefix + ref)
  if (!key) throw new Error('Rezervarea nu este urmărită în această sesiune și locație.')
  return key
}

const reservations = [
  read({
    ...guest, name: 'reservation_options', input: z.strictObject({}),
    description: 'Enumeră spațiile, tipurile de locuri și capacitățile pentru rezervări.',
    read: ctx => booking.getOptions(ctx.slug, ctx.signal),
  }),
  read({
    ...guest, name: 'reservation_plan', input: interval,
    description: 'Arată locurile, disponibilitatea și planul public pe niveluri. point_id este referința publică pentru preferință și galerie.',
    async read(ctx, input) {
      const request = await search(ctx, input)
      return { ...request, ...await booking.getPlan(ctx.slug, request, ctx.signal) }
    },
  }),
  write({
    ...guest, name: 'request_reservation',
    description: 'Solicită o rezervare cu sau fără loc preferat. Locul devine rezervat doar după confirmare.',
    input: interval.extend({
      preferred_point_id: z.string().regex(/^[a-f0-9]{64}$/).optional().describe('Din reservation_plan. Omite pentru alegerea personalului.'),
      customer_name: z.string().trim().min(1).max(80),
      contact: z.string().trim().min(3).max(120),
      notes: z.string().trim().max(300).default(''),
    }),
    async prepare(ctx, { preferred_point_id, customer_name, contact, notes, ...input }) {
      const fields = await search(ctx, input)
      const place = preferred_point_id && (await booking.getPlan(ctx.slug, fields, ctx.signal)).points
        .find(item => item.point_id === preferred_point_id && item.available)
      if (preferred_point_id && !place) throw new Error('Locul preferat este indisponibil. Verifică din nou planul.')
      const request = { ...fields, preferred_point_id, customer_name, contact, notes }
      // Reuse a key only after an uncertain submission of exactly the same fields.
      // Keep neither the contact nor the name in session memory.
      const retry = 'retry:' + createHash('sha256').update(JSON.stringify({
        ...request, option: { kind: fields.option.kind, space_id: fields.option.space_id },
      })).digest('hex')
      const prior = ctx.memory.get(retry)
      const tracked = prior && ctx.memory.get(bookingPrefix + prior)
      return {
        preview: { ...request, loc: place ?? 'La alegerea personalului', fus: 'Europe/Bucharest', reluare: tracked ? prior : undefined },
        async execute() {
          const reservation_ref = tracked && prior ? prior : newId()
          const key = tracked || newId()
          ctx.memory.set(bookingPrefix + reservation_ref, key)
          ctx.memory.set(retry, reservation_ref)
          const result = await booking.sendRequest(ctx.slug, key, request)
          if (result !== 'unknown') ctx.memory.delete(retry)
          if (result === 'stale' || result === 'invalid') {
            ctx.memory.delete(bookingPrefix + reservation_ref)
            throw new Error(result === 'stale' ? 'Disponibilitatea s-a schimbat.' : 'Verifică datele rezervării și contactul.')
          }
          // A lost response can hide a successful write. Preserve tracking for a read-only check.
          const current = await booking.getBooking(key, ctx.signal).catch(() => null)
          if (current) ctx.memory.delete(retry)
          if (!current && result !== 'sent') throw new Error('Trimitere incertă. Verifică reservation_status înainte de altă cerere.')
          return { reservation_ref, rezervare: current, trimitere: 'Cerere transmisă.' }
        },
      }
    },
  }),
  read({
    ...guest, name: 'reservation_status',
    description: 'Verifică rezervările urmărite în sesiune, inclusiv propunerile de alt loc. Paginile pornesc de la 1.',
    input: z.strictObject({ reservation_ref: reference.optional(), page: z.int().positive().default(1) }),
    async read(ctx, { reservation_ref, page }) {
      const refs = reservation_ref ? [reservation_ref] : [...ctx.memory.keys()]
        .filter(id => id.startsWith(bookingPrefix)).map(id => id.slice(bookingPrefix.length)).reverse()
      const selection = reservation_ref ? refs : refs.slice((page - 1) * 3, page * 3)
      const reservations = await Promise.all(selection.map(async ref => ({
        reservation_ref: ref, rezervare: await booking.getBooking(trackingKey(ctx, ref), ctx.signal),
      })))
      return { total: refs.length, rezervari: reservations }
    },
  }),
  write({
    ...guest, name: 'answer_reservation',
    description: 'Acceptă și confirmă locul alternativ ori refuză propunerea, păstrând cererea în așteptare.',
    input: z.strictObject({ reservation_ref: reference, expected_revision: z.int().nonnegative(), accept: z.boolean() }),
    async prepare(ctx, { reservation_ref, expected_revision, accept }) {
      const key = trackingKey(ctx, reservation_ref)
      const current = await booking.getBooking(key, ctx.signal)
      if (!current?.alternative || current.revision !== expected_revision || current.status !== 'pending') {
        throw new Error('Verifică propunerea curentă în reservation_status.')
      }
      if (accept && !current.alternative.available) throw new Error('Locul propus nu mai este disponibil.')
      return {
        preview: { reservation_ref, rezervare: current, accept },
        async execute() {
          await booking.answerReservation(key, expected_revision, accept)
          return { reservation_ref, accept }
        },
      }
    },
  }),
  write({
    ...guest, name: 'dismiss_reservation',
    description: 'Ascunde definitiv cererea din această sesiune. Rezervarea rămâne înregistrată la locație.',
    input: z.strictObject({ reservation_ref: reference }),
    async prepare(ctx, { reservation_ref }) {
      const current = await booking.getBooking(trackingKey(ctx, reservation_ref), ctx.signal)
      return {
        preview: { reservation_ref, rezervare: current, efect: 'Pierzi urmărirea cererii, fără a o anula.' },
        execute: async () => ({ ascunsa: ctx.memory.delete(bookingPrefix + reservation_ref) }),
      }
    },
  }),
]

const qr = z.strictObject({ point_id: z.uuid().toLowerCase().describe('Parametrul point din QR-ul de servire al locației.') })

async function point(ctx: Context, pointId: string) {
  const label = await fetchPoint(ctx.slug, pointId, ctx.signal)
  if (!label) throw new Error('Verifică locația și punctul din QR.')
  return { loc: label, link: ctx.origin + '/m/' + ctx.slug + '?point=' + pointId }
}

const service = [
  read({
    ...guest, name: 'service_point', input: qr,
    description: 'Verifică punctul de servire scanat și deschide meniul lui.',
    read: (ctx, { point_id }) => point(ctx, point_id),
  }),
  write({
    ...guest, name: 'request_service', input: qr,
    description: 'Cheamă personalul la punctul din QR. Nu necesită comandă sau PIN.',
    async prepare(ctx, { point_id }) {
      return {
        preview: await point(ctx, point_id),
        async execute() {
          const id = await requestService(ctx.slug, point_id)
          if (!id) throw new Error('Punctul de servire nu mai este disponibil.')
          ctx.memory.set('service:' + point_id, id)
          return { cerere: 'Transmisă. Urmărește preluarea cu service_status.' }
        },
      }
    },
  }),
  read({
    ...guest, name: 'service_status', input: qr,
    description: 'Verifică preluarea sau încheierea cererii de servire din această sesiune.',
    async read(ctx, { point_id }) {
      const current = await point(ctx, point_id)
      const id = ctx.memory.get('service:' + point_id)
      return { ...current, status: id ? await fetchStatus(point_id, id, ctx.signal) : null }
    },
  }),
]

async function visit(ctx: Context, pointId: string) {
  const place = await point(ctx, pointId)
  const key = ctx.memory.get('visit:' + pointId)
  if (!key) throw new Error('Participă la vizită prin join_visit.')
  try {
    const state = await ordering.getOrder(key, ctx.signal)
    return { place, key, state }
  } catch (error) {
    if (error instanceof ordering.ExpiredVisit) throw new Error('Vizita a expirat. Cere personalului o nouă asociere.')
    throw error
  }
}

const orders = [
  write({
    ...guest, name: 'join_visit', input: qr,
    description: 'Participă la vizita deschisă. PIN-ul de șase cifre se furnizează exclusiv local, în afara conversației.',
    async prepare(ctx, { point_id }) {
      const preview = await point(ctx, point_id)
      const previous = ctx.memory.get('visit:' + point_id)
      if (previous) {
        try {
          await ordering.getOrder(previous, ctx.signal)
          return { preview: { ...preview, stare: 'Participi deja la vizită. Folosește guest_order_state.' } }
        } catch (error) {
          if (!(error instanceof ordering.ExpiredVisit)) throw error
        }
      }
      return {
        preview,
        async execute() {
          const pin = ctx.secret('pin')
          if (!/^\d{6}$/.test(pin)) throw new Error('Configurează local PIN-ul de șase cifre primit de la personal.')
          const key = newId()
          await ordering.joinVisit(ctx.slug, point_id, pin, key)
          ctx.memory.set('visit:' + point_id, key)
          return { ...preview, stare: 'Participi la vizită.' }
        },
      }
    },
  }),
  read({
    ...guest, name: 'guest_order_state', input: qr,
    description: 'Arată coșul propriu și comun, cererile de comandă, deciziile, prepararea și nota. Sumele sunt în bani.',
    async read(ctx, { point_id }) {
      const { state, place } = await visit(ctx, point_id)
      const { cart, items, submissions, bill } = state
      return {
        ...place, cart, items, bill,
        submissions: submissions.map(({ request_id: _, ...submission }) => submission),
        cos_propriu: lei(subtotal(cart.filter(item => item.mine))),
        cos_comun: lei(subtotal(cart)),
        produse_proprii_acceptate: lei(subtotal(items.filter(item => item.mine))),
        rest_comun: lei(bill.due_bani),
      }
    },
  }),
  write({
    ...guest, name: 'add_cart_item',
    description: 'Adaugă un produs în coșul propriu cu opțiunile din order_options. Comanda se trimite separat.',
    input: qr.extend({
      product_id: z.uuid(), quantity: z.int().min(1).max(99),
      modifier_ids: z.array(z.uuid()).max(30).default([]), note: z.string().trim().max(200).default(''),
    }),
    async prepare(ctx, { point_id, ...selection }) {
      const { key, place, state } = await visit(ctx, point_id)
      const [menu, options] = await Promise.all([
        fetchMenu(ctx.slug, ctx.signal), ordering.getOptions(ctx.slug, ctx.signal),
      ])
      const product = menu.products.find(item => item.id === selection.product_id && item.available)
      if (!product) throw new Error('Produsul este indisponibil în această locație.')
      const extras = options.get(product.id)?.filter(option => selection.modifier_ids.includes(option.id))
      if (!extras || extras.length !== selection.modifier_ids.length) throw new Error('Verifică opțiunile produsului.')
      const unit = extras.reduce((sum, option) => sum + option.price_bani, product.price_bani)
      const already = state.cart.filter(item => item.mine && item.product_id === product.id)
        .reduce((sum, item) => sum + item.quantity, 0)
      return {
        preview: { ...place, visit_id: state.visit_id, produs: product.name, optiuni: extras, cantitate: selection.quantity,
          deja_in_cosul_meu: already, observatii: selection.note, unitar: lei(unit), total: lei(unit * selection.quantity) },
        async execute() {
          await ordering.addItem(key, selection)
          return { stare: 'Produs adăugat în coș.' }
        },
      }
    },
  }),
  write({
    ...guest, name: 'set_cart_quantity',
    description: 'Modifică o linie proprie din coș. Cantitatea zero o șterge.',
    input: qr.extend({ item_id: z.uuid(), quantity: z.int().min(0).max(99) }),
    async prepare(ctx, { point_id, item_id, quantity }) {
      const { key, place, state } = await visit(ctx, point_id)
      const item = state.cart.find(line => line.id === item_id && line.mine)
      if (!item || (!item.valid && quantity !== 0)) throw new Error('Verifică linia din coșul propriu. Produsele invalide se pot doar șterge.')
      return {
        preview: { ...place, linie: item, cantitate_noua: quantity, total: lei(item.unit_bani * quantity) },
        async execute() {
          await ordering.changeQuantity(key, item_id, quantity)
          return { item_id, quantity }
        },
      }
    },
  }),
  write({
    ...guest, name: 'place_order',
    description: 'Trimite coșul pentru acceptarea personalului. shared=true include produsele celorlalți doar la cererea explicită a oaspetelui.',
    input: qr.extend({ shared: z.boolean() }),
    async prepare(ctx, { point_id, shared }) {
      const { key, place, state } = await visit(ctx, point_id)
      const lines = state.cart.filter(line => shared || line.mine)
      if (!lines.length || lines.some(line => !line.valid)) throw new Error('Coșul ales este gol sau conține produse invalide.')
      const expected = lines.map(({ id, quantity }) => ({ id, quantity }))
      return {
        preview: { ...place, cos: shared ? 'Comun' : 'Propriu', linii: lines, total: lei(subtotal(lines)) },
        async execute() {
          await ordering.placeOrder(key, shared, ctx.requestId, expected)
          return { stare: 'Comanda a fost trimisă. Produsele intră pe notă după acceptarea personalului.' }
        },
      }
    },
  }),
]

export const operations = [...reservations, ...service, ...orders]
