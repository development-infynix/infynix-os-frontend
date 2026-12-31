import { useQuery, useQueryClient } from '@tanstack/react-query'
import { TriangleAlert, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormField'
import { Loader } from '@/components/Loader'
import { Switch } from '@/components/Switch'
import { ApiError } from '@/lib/api'
import { setNotificationSwitch, SWITCHES_KEY, switchesQuery, type NotificationSwitch } from '@/notifications/api'

interface SwitchCopy {
  key: string
  label: string
  help: string
  /** Shown while it's off: what people will miss. */
  warning?: string
}

/** Every event by group, in the order shown. One the server doesn't offer yet is left out. */
const GROUPS: { title: string; switches: SwitchCopy[] }[] = [
  {
    title: 'Announcements',
    switches: [
      { key: 'announcements.posted', label: 'Posted', help: 'To everyone with the Calendar.' },
      {
        key: 'announcements.changed',
        label: 'Changed or cancelled',
        help: 'A new time, cancelled, or back on.',
        warning: 'People won’t be told when an announcement moves or is cancelled.',
      },
    ],
  },
  {
    title: 'Meetings',
    switches: [
      { key: 'meetings.invited', label: 'New or invited', help: 'Open meetings to everyone; private ones to invitees.' },
      {
        key: 'meetings.changed',
        label: 'Changed or cancelled',
        help: 'A new time or place, cancelled, or back on.',
        warning: 'People won’t be told when a meeting moves or is cancelled.',
      },
    ],
  },
  {
    title: 'Tasks',
    switches: [
      {
        key: 'tasks.assigned',
        label: 'Assigned',
        help: 'To the person given the task, and on a handover.',
        warning: 'People won’t be told when they’re given a task.',
      },
      { key: 'tasks.status', label: 'Status changes', help: 'Each step and new deadline, to the creator and assignee.' },
      { key: 'tasks.failed', label: 'Failed', help: 'When the deadline passes, to the creator and assignee.' },
    ],
  },
  {
    title: 'Follow-ups',
    switches: [
      {
        key: 'followups.assigned',
        label: 'Assigned',
        help: 'To the person given the follow-up, also when its deal moves.',
        warning: 'People won’t be told when they’re given a follow-up.',
      },
      { key: 'followups.status', label: 'Status changes', help: 'Each step and new time, to the creator and assignee.' },
      { key: 'followups.failed', label: 'Failed', help: 'When its time passes, to the creator and assignee.' },
    ],
  },
  {
    title: 'Reports',
    switches: [{ key: 'reports.remarked', label: 'Remark added', help: 'To the person who filed the report.' }],
  },
  {
    title: 'Payments',
    switches: [
      { key: 'payments.recorded', label: 'Recorded', help: 'To you and the deal’s owner.' },
      { key: 'payments.voided', label: 'Voided', help: 'To you and the deal’s owner, with the reason.' },
    ],
  },
]

/** Admin › Manage › Notifications: which events notify people, for the whole company. Each switch saves on its own. */
export function NotificationSwitchesDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const queryClient = useQueryClient()
  const { data, isPending, refetch } = useQuery({ ...switchesQuery(), enabled: open })
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      setError(null)
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  async function save(key: string, enabled: boolean) {
    const put = (value: boolean) =>
      queryClient.setQueryData<NotificationSwitch[]>(SWITCHES_KEY, (current) =>
        current?.map((item) => (item.key === key ? { ...item, enabled: value } : item)),
      )
    setSaving(key)
    setError(null)
    put(enabled)
    try {
      await setNotificationSwitch(key, enabled)
    } catch (caught) {
      put(!enabled)
      setError(caught instanceof ApiError && caught.status !== 500 ? caught.message : 'Couldn’t save. Try again.')
    } finally {
      setSaving(null)
    }
  }

  const state = new Map(data?.map((item) => [item.key, item.enabled]))

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      tabIndex={-1}
      className="app-drawer w-full max-w-sheet border-0 bg-surface p-0 text-ink shadow-dialog outline-none"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
          <div className="mr-auto min-w-0">
            <h2 id={titleId} className="text-body font-semibold text-ink">
              Notifications
            </h2>
            <p className="text-caption text-ink-3">For everyone in the company. Changes save right away.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
          >
            <X size={18} strokeWidth={1.9} />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto bg-canvas px-4 py-4">
          {error && <FormError message={error} />}
          {data ? (
            GROUPS.map((group) => (
              <section key={group.title} aria-label={group.title} className="shrink-0 overflow-hidden rounded-xl bg-surface shadow-lift">
                <h3 className="px-4 pt-3 pb-2 text-body font-semibold text-ink">{group.title}</h3>
                <ul className="divide-y divide-line border-t border-line">
                  {group.switches
                    .filter((item) => state.has(item.key))
                    .map((item) => {
                      const on = state.get(item.key) ?? true
                      return (
                        <li key={item.key} className="flex items-center gap-3 px-4 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="text-body text-ink">{item.label}</p>
                            {!on && item.warning ? (
                              <p role="status" className="flex items-start gap-1.5 text-caption text-danger">
                                <TriangleAlert size={13} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden />
                                {item.warning}
                              </p>
                            ) : (
                              <p className="text-caption text-ink-3">{item.help}</p>
                            )}
                          </div>
                          <Switch
                            checked={on}
                            label={`${group.title}: ${item.label}`}
                            disabled={saving !== null}
                            busy={saving === item.key}
                            onChange={(next) => void save(item.key, next)}
                          />
                        </li>
                      )
                    })}
                </ul>
              </section>
            ))
          ) : (
            <div className="grid flex-1 place-items-center text-center">
              {isPending ? (
                <Loader label="Loading notifications" />
              ) : (
                <div>
                  <p className="text-body text-ink-2">Couldn’t load the notification settings.</p>
                  <Button size="sm" variant="secondary" className="mt-3" onClick={() => void refetch()}>
                    Try again
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}
