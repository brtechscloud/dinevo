import { z } from 'zod'
import type { Point } from '../../src/shared/workspace'
import { removePoint, savePoint } from '../../src/features/floor/api'
import { readLayout, saveLayout } from '../../src/features/floor/layout/api'
import { landmarkKinds, landmarkLimit, landmarkSize } from '../../src/features/floor/layout/landmarks'
import { area, initialPlan, placement, problem, spaceKinds } from '../../src/features/floor/layout/model'
import type { Plan } from '../../src/features/floor/layout/types'
import { galleryInput, prepareGallery, savedPhotos } from './media'
import { read, write, type Context } from './operation'

const editor = { access: 'admin', section: '#sala' } as const
const point_id = z.uuid()
const label = z.string().trim().min(1).max(60)

function pointAt(points: Point[], id: string) {
  const point = points.find(item => item.id === id)
  if (!point) throw new Error('Punctul nu aparține locației alese.')
  return point
}

// A visit and its PIN must never be embedded in the diagram or a proposed change.
function details({ id, label, zone, kind, seats, position }: Point) {
  return { id, label, zone, kind, seats, position }
}

const coord = z.int().min(-100000).max(100000)
const xy = z.strictObject({ x: coord, y: coord })
const size = z.int().min(40).max(5000)
const landmark = z.int().min(landmarkSize.min).max(landmarkSize.max)
const name = z.string().trim().min(1).max(48)
const expected_revision = z.int().min(0)
const schema = z.strictObject({
  spaces: z.array(z.strictObject({ id: z.uuid(), name, kind: z.enum(Object.keys(spaceKinds) as (keyof typeof spaceKinds)[]) })).min(1).max(30),
  levels: z.array(z.strictObject({
    id: z.uuid(), name, spaceId: z.uuid(),
    outline: z.array(xy).min(3).max(64),
    walls: z.array(z.strictObject({ a: xy, b: xy })).max(64),
    doors: z.array(z.strictObject({
      edge: z.int().min(0).max(127).describe('Index de la 0, laturile conturului apoi pereții.'),
      offset: z.int().min(0).max(282842), width: z.int().min(50).max(800), flip: z.boolean(),
    })).max(128),
    items: z.array(xy.extend({ pointId: point_id, width: size, height: size, round: z.boolean() })).max(500),
    landmarks: z.array(xy.extend({ kind: z.enum(landmarkKinds), width: landmark, height: landmark })).max(landmarkLimit).optional(),
  })).min(1).max(30),
})

async function current(ctx: Context, revision: number) {
  const saved = await readLayout(ctx.slug, ctx.signal)
  if (saved.revision !== revision) throw new Error('Planul s-a schimbat. Verifică noua versiune.')
  return saved.plan
}

function validate(plan: Plan, points: Point[]) {
  const levelIds = new Set(plan.levels.map(l => l.id))
  const used = new Set(plan.levels.map(l => l.spaceId))
  const spaces = new Set(plan.spaces.map(s => s.id))
  const ids = plan.levels.flatMap(l => l.items.map(item => item.pointId))
  if (spaces.size !== plan.spaces.length || levelIds.size !== plan.levels.length || used.size !== spaces.size
    || plan.spaces.some(s => !used.has(s.id))) throw new Error('Verifică identificatorii și nivelurile fiecărui spațiu.')
  if (ids.length !== new Set(ids).size) throw new Error('Un punct poate fi așezat o singură dată în plan.')
  const reason = problem(plan, points)
  if (reason) throw new Error(reason)
}

export const planOperations = [
  write({
    ...editor, name: 'configure_point',
    description: 'Creează un punct cu label sau modifică prin point_id. Poți schimba zona, tipul, locurile, ordinea și galeria publică.',
    input: z.strictObject({
      point_id: point_id.optional(), label: label.optional(), zone: label.optional(),
      kind: z.enum(['table', 'room', 'bar']).optional(), seats: z.int().min(1).max(200).optional(),
      position: z.int().min(0).max(999999).optional(), gallery: galleryInput(8).optional(),
    }),
    async prepare(ctx, input) {
      const { points } = await ctx.board()
      const before = input.point_id ? pointAt(points, input.point_id) : undefined
      const label = input.label ?? before?.label
      if (!label) throw new Error('Dă un nume punctului nou.')
      const zone = input.zone ?? before?.zone ?? 'Sală'
      const last = points.reduce((n, item) => item.zone === zone ? Math.max(n, item.position) : n, 0)
      const values = {
        label, zone, kind: input.kind ?? before?.kind ?? 'table', seats: input.seats ?? before?.seats ?? 4,
        position: input.position ?? before?.position ?? Math.min(999999, last + 1),
      }
      if (before?.visit && (before.label !== label || before.kind !== values.kind || values.seats < before.visit.party_size)) {
        throw new Error('Păstrează denumirea, tipul și suficiente locuri pentru vizita în curs.')
      }
      const media = await prepareGallery(ctx, 'point', input.point_id, input.gallery)
      const fields = Object.keys(values) as (keyof typeof values)[]
      if (before && !media.change && fields.every(key => before[key] === values[key])) {
        return { preview: { status: 'Punctul are deja valorile cerute.', before: details(before) } }
      }
      return {
        preview: { before: before && details(before), after: values, gallery: media.preview },
        execute: () => savePoint(ctx.slug, values, input.point_id, media.change),
      }
    },
  }),
  write({
    ...editor, name: 'remove_service_point',
    description: 'Elimină un punct de servire. QR-ul acestuia nu va mai permite servirea.',
    input: z.strictObject({ point_id }),
    async prepare(ctx, { point_id }) {
      const { points, requests } = await ctx.board()
      const point = pointAt(points, point_id)
      if (point.visit || requests.some(item => item.point_id === point_id)) throw new Error('Încheie vizita și cererile active.')
      const removedPhotos = await savedPhotos(ctx, 'point', point_id)
      return { preview: { remove: details(point), removedPhotos, warning: 'Codul QR va fi dezactivat.' },
        execute: () => removePoint(point_id) }
    },
  }),
  read({
    name: 'venue_layout', section: '#sala', access: 'team',
    description: 'Planul salvat în centimetri, punctele de servire și suprafețele. Dacă lipsește, administratorul primește o schiță nesalvată.',
    input: z.strictObject({}),
    async read(ctx) {
      const board = await ctx.board()
      const saved = await readLayout(ctx.slug, ctx.signal)
      const suggestion = !saved.plan.levels.length && board.role === 'admin' ? initialPlan(board.points) : undefined
      const surfaces = (suggestion ?? saved.plan).levels.map(level => ({ level: level.id, area: area(level) }))
      return { ...saved, points: board.points.map(details), surfaces, suggestion }
    },
  }),
  write({
    ...editor, name: 'save_venue_layout',
    description: 'Salvează planul complet, inclusiv spații, niveluri, pereți, uși, repere și puncte. Folosește plan sau suggestion din venue_layout. Toate dimensiunile în cm întregi.',
    input: z.strictObject({ expected_revision, plan: schema }),
    async prepare(ctx, { expected_revision, plan }) {
      const original = await current(ctx, expected_revision)
      validate(plan, (await ctx.board()).points)
      const removed = original.levels.filter(level => !plan.levels.some(l => l.id === level.id)).map(l => l.name)
      return {
        preview: { expected_revision, removed_levels: removed, plan },
        execute: () => saveLayout(ctx.slug, expected_revision, plan),
      }
    },
  }),
  write({
    ...editor, name: 'place_point',
    description: 'Așază, mută sau redimensionează un punct. Folosește centrul în cm și level_id sau destination null pentru a scoate punctul din desen.',
    input: z.strictObject({
      point_id, expected_revision,
      destination: xy.extend({ level_id: z.uuid(), width: size.optional(), height: size.optional(), round: z.boolean().optional() }).nullable(),
    }),
    async prepare(ctx, { point_id, expected_revision, destination }) {
      const { points } = await ctx.board()
      const point = pointAt(points, point_id)
      const plan = await current(ctx, expected_revision)
      const from = plan.levels.find(l => l.items.some(item => item.pointId === point_id))
      const before = from?.items.find(i => i.pointId === point_id)
      if (from) from.items = from.items.filter(i => i.pointId !== point_id)
      if (destination) {
        const { level_id, ...fields } = destination
        const level = plan.levels.find(l => l.id === level_id)
        if (!level) throw new Error('Alege un nivel din planul salvat.')
        level.items.push({ ...(before ?? placement(point)), ...fields })
      } else if (!before) throw new Error('Punctul nu este așezat în plan.')
      validate(plan, points)
      return {
        preview: { expected_revision, point: details(point), from: from?.id, before, destination },
        execute: () => saveLayout(ctx.slug, expected_revision, plan),
      }
    },
  }),
]
