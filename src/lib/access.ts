import { queryOptions } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'
import { api } from './api'
import type { MemberRole, Session } from './auth'

export type AccessKind = 'menu' | 'action'

/** One permission: a sidebar menu, or an action inside one (`parentKey`). */
export interface AccessItem {
  id: string
  key: string
  label: string
  kind: AccessKind
  /** For an action, the menu it belongs to; null for menus. */
  parentKey: string | null
  sortOrder: number
  isActive: boolean
  /** The roles this permission is offered to (e.g. View staff reports: Manager); null for every role. */
  onlyFor?: MemberRole[] | null
}

/** The permissions that apply to a role: the Owner has them all; some are offered to certain roles only. */
export const itemsForRole = (items: AccessItem[], role: MemberRole): AccessItem[] =>
  role === 'owner' ? items : items.filter((item) => !item.onlyFor || item.onlyFor.includes(role))

/** One role card on Admin › Users › Roles. */
export interface RoleSummary {
  role: MemberRole
  /** The role's permissions; every key for the Owner. */
  keys: string[]
  memberCount: number
  /** The Owner: everything, can't be changed. */
  locked: boolean
}

export interface RolesResponse {
  roles: RoleSummary[]
  items: AccessItem[]
}

export const ROLES_KEY = ['access', 'roles'] as const

/** The three role cards and the catalogue to choose from. Owner only. */
export const rolesQuery = () =>
  queryOptions({
    queryKey: ROLES_KEY,
    queryFn: () => api<RolesResponse>('/roles'),
  })

/** Makes `keys` a role's complete permission list; everyone with the role sees it on their next request. */
export const setRolePermissions = (role: MemberRole, keys: string[]) =>
  api<RolesResponse>(`/roles/${role}`, { method: 'PUT', body: JSON.stringify({ keys }) })

/** Owners hold everything; everyone else holds what their role holds (menus and actions). */
export function hasAccess(session: Session | null | undefined, key: string): boolean {
  if (!session) return false
  return session.user.role === 'owner' || (session.access?.includes(key) ?? false)
}

/** Route guard: send a person home when their role lacks the menu. */
export function requireAccess(session: Session, key: string): void {
  if (!hasAccess(session, key)) throw redirect({ to: '/' })
}
