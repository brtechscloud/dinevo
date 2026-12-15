import { z } from 'zod'
import { localTime } from '../../src/features/booking/time'
import { readLayout } from '../../src/features/floor/layout/api'
import { act, propose, save, schedule, taken } from '../../src/features/reservations/api'
import { dayOf, isOnDay, labels, placesFor, today, type Reservation } from '../../src/features/reservations/model'
import type { Board } from '../../src/shared/workspace'
import { read, write, type Context } from './operation'

const team = { access: 'team', section: '#rezervari' } as const
const time = z.string().regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/)
  .describe('Ora României, AAAA-LL-ZZThh:mm, fără fus orar.')
const count = z.int().min(1).max(200)
const reference = z.strictObject({
  business_day: z.iso.date(), reservation_id: z.uuid(), expected_revision: z.int().positive(),
}).describe('Copiază referința din agenda locației înainte de a modifica o rezervare.')

function agenda(ctx: Context, day: string, point?: string | null) {
  return ctx.origin + '/servire/' + ctx.slug + '#rezervari?zi=' + day + (point ? '&punct=' + point : '')
}

function details(row: Reservation) {
  return {
    customer_name: row.customer_name, contact: row.contact, notes: row.notes, guests_count: row.guests_count,
    starts_at: localTime(row.starts_at), ends_at: localTime(row.ends_at),
  }
}

// The day RPC also returns pending requests across all dates. Resolve IDs only
// within this venue and keep the exact version the operator saw.
async function lookup(ctx: Context, ref: z.infer<typeof reference>) {
  const { rows, layout } = await schedule(ctx.slug, ref.business_day, ctx.signal)
  const row = rows.find(r => r.id === ref.reservation_id && r.revision === ref.expected_revision)
  if (!row || (row.status !== 'pending' && row.status !== 'confirmed')) {
    throw new Error('Rezervarea lipsește sau s-a schimbat. Verifică agenda locației.')
  }
  return { row, layout }
}

type Current = Awaited<ReturnType<typeof lookup>>

async function places(ctx: Context, board: Board, start: string, end: string, current?: Current) {
  const [layout, busy] = await Promise.all([
    current?.layout ?? readLayout(ctx.slug, ctx.signal),
    taken(ctx.slug, start, end, current?.row.id, ctx.signal),
  ])
  // Never send the visit (which includes the PIN) with a candidate place.
  return placesFor(board.points, layout.plan).map(({ id, label, kind, seats, area, spaceId }) => ({
    id, label, kind, seats, area, space_id: spaceId, available: !busy.has(id),
  }))
}

export function reservations(working: (ctx: Context) => Promise<Board>) {
  return [
    read({
      ...team, name: 'reservations',
      description: 'Agenda echipei pe zi, loc și stare. Cu pending_all vezi cererile de confirmat pentru toate datele. Orele sunt locale.',
      input: z.strictObject({
        business_day: z.iso.date().optional(), pending_all: z.boolean().optional(), point_id: z.uuid().optional(),
        status: z.enum(Object.keys(labels)).optional(), include_contact: z.boolean().optional(),
      }),
      async read(ctx, { business_day = today(), pending_all, point_id, status, include_contact }) {
        const { rows } = await schedule(ctx.slug, business_day, ctx.signal)
        const selected = rows.filter(r => (pending_all ? r.status === 'pending' : isOnDay(r, business_day))
          && (!point_id || r.point_id === point_id || (r.status === 'pending' &&
            (r.preferred_id === point_id || r.proposed_id === point_id))) && (!status || status === r.status))
        return {
          agenda: agenda(ctx, business_day, point_id),
          rows: selected.map(r => ({
            ...r, ...details(r), contact: include_contact ? r.contact : undefined,
            reference: { business_day: dayOf(r.starts_at), reservation_id: r.id, expected_revision: r.revision },
          })),
        }
      },
    }),
    read({
      ...team, name: 'reservation_conflicts',
      description: 'Arată locurile libere și ocupate în interval. La editare, existing exclude rezervarea curentă.',
      input: z.strictObject({
        starts_at: time, ends_at: time, existing: reference.optional(), guests_count: count.optional(),
        point_kind: z.enum(['table', 'bar', 'room']).optional(),
      }),
      async read(ctx, a) {
        const current = a.existing && await lookup(ctx, a.existing)
        const list = await places(ctx, await ctx.board(), a.starts_at, a.ends_at, current)
        return list.filter(p => p.seats >= (a.guests_count ?? 1) && (!a.point_kind || p.kind === a.point_kind))
      },
    }),
    write({
      ...team, name: 'save_reservation',
      description: 'Rezervare nouă confirmată cu point_id, customer_name, guests_count, starts_at și ends_at. Pentru confirmare sau editare trimite existing, point_id și doar câmpurile schimbate.',
      input: z.strictObject({
        point_id: z.uuid(), existing: reference.optional(), customer_name: z.string().trim().min(1).max(80).optional(),
        contact: z.union([z.literal(''), z.string().trim().min(3).max(120)]).optional(),
        notes: z.string().trim().max(300).optional(),
        starts_at: time.optional(), ends_at: time.optional(), guests_count: count.optional(),
      }),
      async prepare(ctx, { existing, point_id, ...changes }) {
        const board = await working(ctx)
        const current = existing && await lookup(ctx, existing)
        const row = current?.row
        const original = row && details(row)
        const { customer_name, starts_at, ends_at, guests_count, contact = '', notes = '' } = { ...original, ...changes }
        if (!customer_name || !starts_at || !ends_at || !guests_count) {
          throw new Error('Pentru o rezervare nouă indică numele, intervalul și numărul de persoane.')
        }
        const values = { customer_name, starts_at, ends_at, guests_count, contact, notes }
        const list = await places(ctx, board, starts_at, ends_at, current)
        const point = list.find(p => p.id === point_id)
        if (!point?.available || point.seats < guests_count) throw new Error('Alege un loc disponibil pentru întregul grup.')
        if (row?.status === 'pending') {
          if (point.kind !== row.kind || (point.space_id !== row.space_id &&
            list.some(p => p.space_id === row.space_id && p.kind === row.kind && p.seats >= guests_count))) {
            throw new Error('Respectă tipul și spațiul cerut sau propune o alternativă.')
          }
          if (row.preferred_id && (point.id !== row.preferred_id || point.label !== row.preferred_label ||
            point.space_id !== row.space_id || Object.entries(changes).some(([key, value]) =>
              value !== original?.[key as keyof typeof values]))) {
            throw new Error('Confirmă preferința fără alte modificări sau propune o alternativă.')
          }
        } else if (row?.preferred_id && row.point_id !== point.id) {
          throw new Error('Locul deja agreat cu oaspetele rămâne fix.')
        }
        const link = agenda(ctx, starts_at.slice(0, 10), point_id)
        return {
          preview: { existing, previous_point: row?.point_label, point, ...values,
            contact: changes.contact, status: 'confirmed', link },
          async execute() {
            await save(ctx.slug, point.id, values, row)
            return { status: 'confirmed', point: point.label, starts_at, ends_at, link }
          },
        }
      },
    }),
    write({
      ...team, name: 'propose_reservation',
      description: 'Propune alt loc unei cereri în așteptare. Înlocuiește oferta anterioară. Oaspetele decide.',
      input: z.strictObject({ existing: reference, point_id: z.uuid() }),
      async prepare(ctx, { existing, point_id }) {
        const board = await working(ctx)
        const current = await lookup(ctx, existing)
        const { row } = current
        const { starts_at, ends_at } = details(row)
        const point = (await places(ctx, board, starts_at, ends_at, current)).find(p => p.id === point_id)
        if (row.status !== 'pending' || !point?.available || point.kind !== row.kind || point.seats < row.guests_count) {
          throw new Error('Verifică cererea, tipul, capacitatea și disponibilitatea locului.')
        }
        if (row.preferred_id === point.id && row.preferred_label === point.label && row.space_id === point.space_id) {
          throw new Error('Acesta este locul preferat. Folosește save_reservation pentru confirmare.')
        }
        const link = agenda(ctx, dayOf(row.starts_at))
        return {
          preview: { existing, customer_name: row.customer_name, starts_at, ends_at, guests_count: row.guests_count,
            preferred: row.preferred_label, replaces: row.proposed_label, proposed: point, link },
          async execute() {
            await propose(row, point.id)
            return { status: 'pending', proposed: point.label, link }
          },
        }
      },
    }),
    write({
      ...team, name: 'reservation_action',
      description: 'Înregistrează sosirea și deschide vizita, anulează o rezervare, respinge o cerere sau marchează neprezentarea.',
      input: z.strictObject({ existing: reference, action_name: z.enum(['arrive', 'cancel', 'no_show']) }),
      async prepare(ctx, { existing, action_name }) {
        const board = await working(ctx)
        const { row } = await lookup(ctx, existing)
        const point = board.points.find(p => p.id === row.point_id)
        if (action_name !== 'cancel' && (row.status !== 'confirmed' || Date.parse(row.starts_at) > Date.now())) {
          throw new Error('Verifică ora de început și confirmarea rezervării.')
        }
        if (action_name === 'arrive' && (!point || point.visit || Date.parse(row.ends_at) <= Date.now())) {
          throw new Error('Verifică intervalul și ocuparea locului.')
        }
        const link = action_name === 'arrive' ? ctx.origin + '/servire/' + ctx.slug + '#sala?vizita=' + row.point_id
          : agenda(ctx, dayOf(row.starts_at))
        return {
          preview: { existing, action_name, status: row.status, customer_name: row.customer_name,
            point: row.point_label ?? row.preferred_label, guests_count: row.guests_count,
            starts_at: localTime(row.starts_at), ends_at: localTime(row.ends_at), link },
          async execute() {
            await act(row, action_name)
            return { status: { arrive: 'arrived', cancel: 'cancelled', no_show: 'no_show' }[action_name], link }
          },
        }
      },
    }),
  ]
}
