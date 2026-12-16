import type { StaffRole } from './workspace'

export const permissionLabels = {
  service: 'Servire și vizite',
  reservations: 'Rezervări',
  kitchen: 'Pregătire la bucătărie',
  bar: 'Pregătire la bar',
  billing: 'Note și încasări',
  catalog: 'Catalog și meniu',
  layout: 'Configurarea planului',
  team: 'Administrarea echipei',
  stock: 'Stoc și rețete',
  receive: 'Recepții și facturi',
  transfer: 'Transferuri de stoc',
  supply: 'Aprovizionare',
  costs: 'Costuri și marje',
  finance: 'Date financiare',
  reports: 'Rapoarte',
  integrations: 'Integrări',
  customers: 'Clienți și fidelitate',
} as const

export type Permission = keyof typeof permissionLabels
export const roleLabels: Record<StaffRole, string> = {
  owner: 'Proprietar', administrator: 'Administrator', manager: 'Manager', gestionar: 'Gestionar',
  bucatar: 'Bucătar', barman: 'Barman', ospatar: 'Ospătar', receptioner: 'Recepționer',
}
export const staffRoles: StaffRole[] = ['administrator', 'manager', 'gestionar', 'bucatar', 'barman', 'ospatar', 'receptioner']

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === 'string' && Object.hasOwn(roleLabels, value)
}

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && Object.hasOwn(permissionLabels, value)
}
type Access = { permissions: string[] }

export function can(access: Access, permission: Permission) {
  return access.permissions.includes(permission)
}

export function canAny(access: Access, permissions: Permission[]) {
  return permissions.some(permission => can(access, permission))
}
