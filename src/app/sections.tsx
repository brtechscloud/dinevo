import { lazy, type ComponentType } from 'react'
import {
  ArrowLeftRight, BellRing, BookOpen, CalendarDays, ChartColumn, ChefHat, CircleUserRound, ClipboardCheck,
  LayoutDashboard, LayoutGrid, Package, Plug, ReceiptText, SlidersHorizontal, Store, UsersRound, type LucideIcon,
} from 'lucide-react'
import type { Board, WorkspaceProps } from '../shared/workspace'
import { can, canAny, type Permission } from '../shared/permissions'
import { Queue } from '../features/service/Queue'
import { Team } from '../features/team'

const FloorPlan = lazy(() => import('../features/floor').then(m => ({ default: m.FloorPlan })))
const Reservations = lazy(() => import('../features/reservations').then(m => ({ default: m.Reservations })))
const Kitchen = lazy(() => import('../features/orders').then(m => ({ default: m.Kitchen })))
const OrderRequests = lazy(() => import('../features/orders').then(m => ({ default: m.OrderRequests })))
const Billing = lazy(() => import('../features/orders').then(m => ({ default: m.Billing })))
const Routing = lazy(() => import('../features/orders').then(m => ({ default: m.Routing })))
const Inventory = lazy(() => import('../features/inventory').then(m => ({ default: m.Inventory })))
const Transfers = lazy(() => import('../features/transfers').then(m => ({ default: m.Transfers })))
const OperationsOverview = lazy(() => import('../features/overview').then(m => ({ default: m.OperationsOverview })))
const Customers = lazy(() => import('../features/insights').then(m => ({ default: m.Customers })))
const Reports = lazy(() => import('../features/insights').then(m => ({ default: m.Reports })))
const Integrations = lazy(() => import('../features/integrations').then(m => ({ default: m.Integrations })))

type Section = {
  href: string
  label: string
  icon: LucideIcon
  screen: ComponentType<WorkspaceProps>
  any?: Permission[]
  all?: Permission[]
  count?: (board: Board) => number
}

const operations: Section[] = [
  { href: '#sala', label: 'Planul locației', icon: LayoutGrid, screen: FloorPlan, any: ['service', 'layout'] },
  { href: '#rezervari', label: 'Rezervări', icon: CalendarDays, screen: Reservations, any: ['reservations'],
    count: b => b.pending_reservations },
  { href: '#cereri', label: 'Cereri', icon: BellRing, screen: Queue, any: ['service'],
    count: b => b.requests.filter(r => r.status === 'pending').length },
  { href: '#comenzi', label: 'Comenzi de confirmat', icon: ClipboardCheck, screen: OrderRequests, any: ['service'],
    count: b => b.pending_orders },
  { href: '#bucatarie', label: 'Bucătărie și bar', icon: ChefHat, screen: Kitchen, any: ['kitchen', 'bar', 'service'],
    count: b => b.tickets.length },
  { href: '#note', label: 'Note de plată', icon: ReceiptText, screen: Billing, any: ['billing'] },
  { href: '#echipa', label: 'Echipă', icon: UsersRound, screen: Team },
]

const management: Section[] = [
  { href: '#preparare', label: 'Stații și opțiuni', icon: SlidersHorizontal, screen: Routing, any: ['catalog'] },
  { href: '#stoc', label: 'Gestiune', icon: Package, screen: Inventory, any: ['stock', 'receive', 'supply'] },
  { href: '#transferuri', label: 'Transferuri', icon: ArrowLeftRight, screen: Transfers, any: ['transfer'] },
  { href: '#centralizator', label: 'Centralizator', icon: LayoutDashboard, screen: OperationsOverview, any: ['reports'] },
  { href: '#clienti', label: 'Clienți', icon: CircleUserRound, screen: Customers, any: ['customers'] },
  { href: '#rapoarte', label: 'Rapoarte', icon: ChartColumn, screen: Reports, any: ['reports'] },
  { href: '#integrari', label: 'Integrări', icon: Plug, screen: Integrations, any: ['integrations'] },
]

function allowed(board: Pick<Board, 'permissions'>, section: Section) {
  return (!section.any || canAny(board, section.any)) && (!section.all || section.all.every(key => can(board, key)))
}

export function currentSection(board: Pick<Board, 'permissions'>, hash: string): Section {
  const sections = [...operations, ...management].filter(section => allowed(board, section))
  return sections.find(item => item.href === hash.split('?')[0]) ?? sections[0]
}

export function Sections({ slug, board, active, close }: { slug: string, board: Board, active: string, close: () => void }) {
  function item({ href, label, icon: Icon, count }: Section) {
    const total = count?.(board)
    return <a key={href} href={href} onClick={close} aria-current={active === href ? 'page' : undefined}>
      <Icon aria-hidden />{label}{!!total && <span className="section-count">{total}</span>}
    </a>
  }

  const managementItems = management.filter(section => allowed(board, section))
  return <nav className="sections" aria-label="Operațiuni">
    {operations.filter(section => allowed(board, section)).map(item)}
    {(board.role === 'admin' || can(board, 'catalog') || managementItems.length > 0) && <>
      <h2>Administrare</h2>
      {board.staff_role === 'owner' && <a href="/admin"><Store aria-hidden />Locații</a>}
      {can(board, 'catalog') && <a href={'/admin/' + slug}><BookOpen aria-hidden />Meniu</a>}
      {managementItems.map(item)}
    </>}
  </nav>
}
