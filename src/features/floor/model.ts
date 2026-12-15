import type { Point, Staff } from '../../shared/workspace'

export const kinds = { table: 'Masă', bar: 'Bar', room: 'Cameră' }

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

export function groupedPoints(points: Point[], zone: string, filter: string, mine?: string) {
  const groups = new Map<string, Point[]>()
  for (const point of points) {
    if (zone && point.zone !== zone) continue
    if (filter === 'free' && point.visit) continue
    if (filter === 'busy' && !point.visit) continue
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
