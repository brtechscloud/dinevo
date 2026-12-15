import type { Board, Point, Staff } from '../../shared/workspace'

export const kinds = { table: 'Masă', bar: 'Loc la bar', room: 'Cameră' }

function quantity(count: number, singular: string, plural: string) {
  const withDe = count >= 20 && (count % 100 === 0 || count % 100 >= 20)
  return count === 1 ? '1 ' + singular : count + (withDe ? ' de ' : ' ') + plural
}

export const people = (count: number) => quantity(count, 'oaspete', 'oaspeți')
export const capacity = (count: number) => quantity(count, 'loc', 'locuri')

export function staffName(member: Staff) {
  return member.name + (member.mine ? ' (tu)' : '')
}

export function since(date: string) {
  return new Date(date).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })
}

export type Booking = Board['bookings'][number] & { active: boolean }

export function nextBookings(bookings: Board['bookings'], now = Date.now()) {
  const result = new Map<string, Booking>()
  for (const booking of bookings) {
    if (Date.parse(booking.ends_at) <= now) continue
    const first = result.get(booking.point_id)
    if (first && Date.parse(first.starts_at) <= Date.parse(booking.starts_at)) continue
    result.set(booking.point_id, { ...booking, active: Date.parse(booking.starts_at) <= now })
  }
  return result
}

export function occupancy(point: Point, booking?: Booking) {
  const state = point.visit ? 'busy' : booking?.active ? 'reserved' : 'free'
  const name = { busy: 'Ocupat', reserved: 'Rezervat', free: 'Liber' }[state]
  return { state, label: point.kind === 'bar' ? name : name + 'ă' }
}

export function groupedPoints(points: Point[], bookings: Map<string, Booking>, zone: string, filter: string, mine?: string) {
  const groups = new Map<string, Point[]>()
  for (const point of points) {
    if (zone && point.zone !== zone) continue
    if (filter && filter !== 'mine' && filter !== occupancy(point, bookings.get(point.id)).state) continue
    if (filter === 'mine' && (!mine || point.visit?.assignee !== mine)) continue
    const list = groups.get(point.zone) ?? []
    list.push(point)
    groups.set(point.zone, list)
  }
  for (const list of groups.values()) {
    list.sort((a, b) => a.position - b.position || a.label.localeCompare(b.label, 'ro', { numeric: true }))
  }
  return groups
}
