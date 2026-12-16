export type Venue = {
  slug: string
  name: string
  address: string
  role: 'admin' | 'waiter'
  staff_role: StaffRole
  permissions: string[]
  home: string
  organization: string
  organization_revision: string | null
  revision: string
}
export type StaffRole = 'owner' | 'administrator' | 'manager' | 'gestionar' | 'bucatar' | 'barman' | 'ospatar' | 'receptioner'
export type Staff = { id: string, name: string, shift_since: string | null, mine: boolean, role: StaffRole }

export type Visit = {
  id: string
  party_size: number
  opened_at: string
  assignee: string | null
  pin: string | null
}

export type Point = {
  id: string
  label: string
  zone: string
  kind: 'table' | 'bar' | 'room'
  seats: number
  position: number
  visit: Visit | null
}

export type ServiceRequest = {
  id: string
  point_id: string
  label: string
  status: 'pending' | 'accepted'
  created_at: string
  mine: boolean
}

export type Board = {
  menu_id: string
  role: Venue['role']
  staff_role: StaffRole
  permissions: string[]
  points: Point[]
  staff: Staff[]
  requests: ServiceRequest[]
  tickets: { id: string, label: string, status: 'queued' | 'ready' }[]
  bookings: { id: string, point_id: string, starts_at: string, ends_at: string }[]
  pending_reservations: number
  pending_orders: number
  layout_revision: number
}

export type WorkspaceProps = {
  slug: string
  board: Board
  refresh: () => void
  revision: number
}
