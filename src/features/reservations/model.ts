import { bookingDate, defaultEnd, defaultStart, localNow, localTime, shiftMinutes } from '../booking/time'
import type { Plan } from '../floor/layout/types'
import type { Point } from '../../shared/workspace'

export const labels = {
  pending: 'De confirmat', confirmed: 'Confirmată', arrived: 'În desfășurare',
  completed: 'Încheiată', cancelled: 'Anulată', no_show: 'Neprezentare',
}
export type Reservation = {
  id: string
  revision: number
  status: keyof typeof labels
  point_id: string | null
  point_label: string | null
  preferred_id: string | null
  preferred_label: string | null
  proposed_id: string | null
  proposed_label: string | null
  declined_label: string | null
  space_id: string | null
  space_name: string | null
  kind: Point['kind']
  customer_name: string
  contact: string
  guests_count: number
  starts_at: string
  ends_at: string
  notes: string
}
export type Action = 'arrive' | 'cancel' | 'no_show'
export type Panel = { mode: 'edit', row?: Reservation } | { mode: 'respond' | Action, row: Reservation }
export type Place = Point & { spaceId: string | null, area: string }

export function placesFor(points: Point[], plan: Plan): Place[] {
  const spaces = new Map(plan.spaces.map(space => [space.id, space.name]))
  const areas = new Map<string, Pick<Place, 'spaceId' | 'area'>>()
  for (const level of plan.levels) {
    const area = [spaces.get(level.spaceId), level.name].filter(Boolean).join(' · ')
    for (const item of level.items) areas.set(item.pointId, { spaceId: level.spaceId, area })
  }
  return points.map(point => ({
    ...point, ...(areas.get(point.id) ?? { spaceId: null, area: point.zone }),
  })).sort((a, b) => a.area.localeCompare(b.area, 'ro') || a.position - b.position ||
    a.label.localeCompare(b.label, 'ro', { numeric: true }))
}

export const dayOf = (timestamp: string) => localTime(timestamp).slice(0, 10)
export const today = () => localNow().slice(0, 10)
export const addDays = (day: string, count: number) => shiftMinutes(day + 'T12:00', count * 1440).slice(0, 10)

export function interval(row: Reservation) {
  const end = dayOf(row.starts_at) === dayOf(row.ends_at)
    ? localTime(row.ends_at).slice(11) : bookingDate.format(new Date(row.ends_at))
  return bookingDate.format(new Date(row.starts_at)) + ' – ' + end
}

export function isOnDay(row: Reservation, day: string) {
  return (dayOf(row.starts_at) <= day && localTime(row.ends_at) > day + 'T00:00') ||
    (row.status === 'arrived' && day === today())
}

export function initialTimes(day: string, kind: Point['kind'], row?: Reservation) {
  if (row) return { start: localTime(row.starts_at), end: localTime(row.ends_at) }
  const start = kind === 'room' ? day + 'T15:00' :
    day === today() ? defaultStart(localNow(), false) : day + 'T12:00'
  return { start, end: defaultEnd(start, kind) }
}
