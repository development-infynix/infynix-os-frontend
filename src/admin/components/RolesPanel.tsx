import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Briefcase, Crown, Info, Lock, Users, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormField'
import { Loader } from '@/components/Loader'
import {
  ROLES_KEY,
  itemsForRole,
  rolesQuery,
  setRolePermissions,
  type AccessItem,
  type RoleSummary,
  type RolesResponse,
} from '@/lib/access'
import { ApiError } from '@/lib/api'
import { ROLE_LABEL, type MemberRole } from '@/lib/auth'

const failure = (error: unknown, fallback: string) =>
  error instanceof ApiError && error.status !== 500 ? error.message : fallback

const ROLE_ICON: Record<MemberRole, LucideIcon> = { owner: Crown, manager: Briefcase, staff: Users }

const ROLE_HINT: Record<MemberRole, string> = {
  owner: 'Everything, always. Can’t be changed.',
  manager: 'Runs pipelines and the team’s deals.',
  staff: 'Works their own deals.',
}

/**
 * Actions that sit under another action rather than straight under their menu:
 * the Actions-tab cards need "See the Actions tab". The server checks the same.
 */
const NEEDS: Record<string, string> = {
  'crm.pipelines': 'crm.actions',
  'crm.stages': 'crm.actions',
  'crm.assign': 'crm.actions',
  'crm.transfer': 'crm.actions',
}

/** What a permission depends on: another action, its menu, or nothing for a menu. */
const parentOf = (item: AccessItem) => NEEDS[item.key] ?? item.parentKey

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

/**
 * Admin › Users › Roles: one card per role. Opening Manager or Staff shows its
 * permission list; everyone with that role gets exactly that list
 * (docs/role-permissions.md). The Owner's card opens a read-only view.
 */
export function RolesPanel() {
  const { data, isPending, isError, refetch } = useQuery(rolesQuery())
  const [open, setOpen] = useState<MemberRole | null>(null)
  const role = data?.roles.find((item) => item.role === open) ?? null

  if (isPending) {
    return (
      <div className="grid min-h-64 flex-1 place-items-center">
        <Loader label="Loading roles" />
      </div>
    )
  }
  if (isError) {
    return (
      <div className="grid min-h-64 flex-1 place-items-center px-4 text-center">
        <div>
          <p className="text-body text-ink-2">Couldn’t load the roles.</p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      </div>
    )
  }

  return (
    <>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3" aria-label="Roles">
        {data.roles.map((summary) => (
          <li key={summary.role} className="flex">
            <RoleCard
              summary={summary}
              total={itemsForRole(data.items, summary.role).length}
              onOpen={() => setOpen(summary.role)}
            />
          </li>
        ))}
      </ul>
      <RoleDrawer role={role} items={data.items} onClose={() => setOpen(null)} />
    </>
  )
}

/** The Roles tab's header button: how roles work, in a small drop-down. */
export function RolesInfoButton() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <Button
        variant="secondary"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="How roles work"
        title="How roles work"
        className="w-9 px-0!"
      >
        <Info size={16} strokeWidth={2} className="shrink-0" aria-hidden />
      </Button>
      {open && (
        <div
          id={panelId}
          role="note"
          className="absolute right-0 z-20 mt-1 w-72 rounded-lg bg-surface px-3.5 py-3 text-label text-ink-2 shadow-dialog"
        >
          Everyone gets the permissions of their role. Change a role here and it applies to all its people the next
          time they open a page.
        </div>
      )}
    </div>
  )
}

function RoleCard({ summary, total, onOpen }: { summary: RoleSummary; total: number; onOpen: () => void }) {
  const Icon = ROLE_ICON[summary.role]
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className="card-3d relative flex min-h-36 w-full flex-col justify-between rounded-xl p-5 text-left"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary-soft text-secondary-text">
          <Icon size={18} strokeWidth={2} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-body font-semibold text-ink">
            {ROLE_LABEL[summary.role]}
            {summary.locked && (
              <Lock size={13} strokeWidth={2.2} className="text-ink-3" aria-label="Can’t be changed" />
            )}
          </h2>
          <p className="mt-0.5 text-label text-ink-2">{ROLE_HINT[summary.role]}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3 text-caption text-ink-3">
        <span className="tabular-nums">{people(summary.memberCount)}</span>
        <span className="tabular-nums">
          {summary.locked ? 'All permissions' : `${summary.keys.length} of ${total} permissions`}
        </span>
      </div>
    </button>
  )
}

/** A role's permissions in a right-side sheet: each menu with its actions beneath it. */
function RoleDrawer({ role, items, onClose }: { role: RoleSummary | null; items: AccessItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [busy, setBusy] = useState(false)
  const open = !!role

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  const close = () => {
    if (!busy) onClose()
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
      tabIndex={-1}
      className="app-drawer w-full max-w-sheet border-0 bg-surface p-0 text-ink shadow-dialog outline-none"
    >
      {role && (
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
            <div className="mr-auto min-w-0">
              <h2 id={titleId} className="text-body font-semibold text-ink">
                {ROLE_LABEL[role.role]} permissions
              </h2>
              <p className="text-caption text-ink-3 tabular-nums">{people(role.memberCount)}</p>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
            >
              <X size={18} strokeWidth={1.9} />
            </button>
          </div>
          {role.locked ? (
            <OwnerPermissions />
          ) : (
            <PermissionEditor
              key={role.role}
              role={role}
              items={itemsForRole(items, role.role)}
              onBusyChange={setBusy}
            />
          )}
        </div>
      )}
    </dialog>
  )
}

/**
 * The list and its Save share one baseline: what the server last confirmed.
 * Turning a menu on turns on all its actions (untick any you don't want);
 * turning it off turns them off; turning an action on turns on
 * what it needs.
 */
function PermissionEditor({
  role,
  items,
  onBusyChange,
}: {
  role: RoleSummary
  items: AccessItem[]
  onBusyChange: (busy: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<Set<string>>(() => new Set(role.keys))
  const [baseline, setBaseline] = useState(() => role.keys.join('|'))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const byKey = new Map(items.map((item) => [item.key, item]))
  const menus = items.filter((item) => item.kind === 'menu')
  const actionsOf = (menuKey: string) => items.filter((item) => item.parentKey === menuKey)
  /** Every permission that depends on `key`, directly or through another. */
  const dependents = (key: string): string[] =>
    items.filter((item) => parentOf(item) === key).flatMap((item) => [item.key, ...dependents(item.key)])

  function toggle(key: string) {
    setSaved(false)
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
        for (const child of dependents(key)) next.delete(child)
      } else {
        for (let item = byKey.get(key); item; item = byKey.get(parentOf(item) ?? '')) next.add(item.key)
        // Turning a menu on turns on everything inside it; each can then be unticked.
        if (byKey.get(key)?.kind === 'menu') for (const child of dependents(key)) next.add(child)
      }
      return next
    })
  }

  const orderedKeys = items.filter((item) => selected.has(item.key)).map((item) => item.key)
  const dirty = orderedKeys.join('|') !== baseline

  async function save() {
    setSaving(true)
    onBusyChange(true)
    setError(null)
    setSaved(false)
    try {
      const next = await setRolePermissions(role.role, orderedKeys)
      queryClient.setQueryData<RolesResponse>(ROLES_KEY, next)
      const keys = next.roles.find((item) => item.role === role.role)?.keys ?? orderedKeys
      setSelected(new Set(keys))
      setBaseline(keys.join('|'))
      setSaved(true)
    } catch (e) {
      setError(failure(e, 'Couldn’t save these permissions. Try again.'))
    } finally {
      setSaving(false)
      onBusyChange(false)
    }
  }

  function reset() {
    setSelected(new Set(baseline ? baseline.split('|') : []))
    setError(null)
    setSaved(false)
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto bg-canvas px-4 py-4">
        {error && (
          <div className="mb-3">
            <FormError message={error} />
          </div>
        )}
        <div className="flex flex-col gap-3">
          {menus.map((menu) => {
            const actions = actionsOf(menu.key)
            const menuOn = selected.has(menu.key)
            return (
              <section key={menu.key} className="overflow-hidden rounded-xl bg-surface shadow-lift">
                <PermissionRow
                  item={menu}
                  checked={menuOn}
                  disabled={saving}
                  onToggle={() => toggle(menu.key)}
                  strong
                />
                {actions.length > 0 && (
                  <ul className="divide-y divide-line border-t border-line bg-canvas/40">
                    {actions.map((action) => {
                      const needs = NEEDS[action.key]
                      const blocked = !menuOn || (needs !== undefined && !selected.has(needs))
                      return (
                        <li key={action.key}>
                          <PermissionRow
                            item={action}
                            checked={selected.has(action.key)}
                            disabled={saving || !menuOn}
                            onToggle={() => toggle(action.key)}
                            depth={needs ? 2 : 1}
                            hint={
                              blocked && menuOn && needs ? `Needs “${byKey.get(needs)?.label ?? needs}”` : undefined
                            }
                          />
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-line bg-canvas/60 px-5 py-3.5">
        <p className="text-caption text-ink-3 tabular-nums" aria-live="polite">
          {orderedKeys.length} of {items.length} permissions{saved && !dirty ? ' · Saved' : ''}
        </p>
        <Button size="sm" variant="secondary" className="ml-auto" onClick={reset} disabled={!dirty || saving}>
          Reset
        </Button>
        <Button size="sm" variant="primary" onClick={() => void save()} loading={saving} disabled={!dirty}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </>
  )
}

function PermissionRow({
  item,
  checked,
  disabled,
  onToggle,
  strong = false,
  depth = 0,
  hint,
}: {
  item: AccessItem
  checked: boolean
  disabled: boolean
  onToggle: () => void
  /** A menu: the section's heading row. */
  strong?: boolean
  /** 1 for an action under its menu, 2 for one under another action. */
  depth?: 0 | 1 | 2
  /** Why turning it on will also turn on something else. */
  hint?: string
}) {
  const indent = depth === 2 ? 'pl-12' : depth === 1 ? 'pl-7' : 'pl-3.5'
  return (
    <label
      className={`flex items-center gap-3 py-2.5 pr-3.5 ${indent} ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-surface-hover'
      }`}
    >
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-secondary"
        checked={checked}
        onChange={onToggle}
        disabled={disabled}
      />
      <span className="min-w-0 flex-1">
        <span className={`block text-body ${strong ? 'font-semibold text-ink' : 'text-ink'}`}>{item.label}</span>
        {hint && <span className="block text-caption text-ink-3">{hint}</span>}
      </span>
    </label>
  )
}

/** The Owner's view: nothing to choose, so a statement instead of a list. */
function OwnerPermissions() {
  return (
    <>
      <div className="grid flex-1 place-items-center overflow-y-auto bg-canvas px-6 py-10 text-center">
        <div>
          <OwnerAccessIllustration />
          <p className="mt-5 text-title font-semibold text-ink">Every permission, always on</p>
          <p className="mx-auto mt-1.5 max-w-[36ch] text-body text-ink-2">
            The Owner holds every menu and action, so there is nothing to choose here. Open Manager or Staff to set
            theirs.
          </p>
        </div>
      </div>
      <div className="border-t border-line bg-canvas/60 px-5 py-3.5">
        <p className="text-caption text-ink-3">The Owner’s permissions can’t be changed.</p>
      </div>
    </>
  )
}

/**
 * "Everything unlocked": a shield on a dashed ring of granted items. Drawn with
 * the theme tokens so it follows light and dark without a second asset.
 */
function OwnerAccessIllustration() {
  const cx = 120
  const cy = 50
  const ring = 40
  const dots = Array.from({ length: 8 }, (_, index) => {
    const angle = (index * Math.PI) / 4
    return { x: cx + Math.cos(angle) * ring, y: cy + Math.sin(angle) * ring }
  })

  return (
    <svg viewBox="0 0 240 100" aria-hidden className="mx-auto block h-auto w-full max-w-[240px]" fill="none">
      <circle cx={cx} cy={cy} r="34" fill="var(--secondary-soft)" />
      <circle
        cx={cx}
        cy={cy}
        r={ring}
        stroke="var(--line-strong)"
        strokeWidth="1.5"
        strokeDasharray="3 5"
        strokeLinecap="round"
      />
      {dots.map((dot) => (
        <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r="2.6" fill="var(--secondary-text)" opacity="0.55" />
      ))}
      <path
        d="M120 24l22 8v18c0 13-9 24-22 28-13-4-22-15-22-28V32l22-8z"
        fill="var(--surface)"
        stroke="var(--secondary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M110 50l7 7 14-15"
        stroke="var(--secondary)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
