import { useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import {
  Bell,
  CalendarDays,
  CheckCheck,
  FileText,
  IndianRupee,
  ListChecks,
  Megaphone,
  PhoneCall,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { EmptyState } from '@/components/EmptyState'
import { FormError } from '@/components/FormField'
import { Loader } from '@/components/Loader'
import { CALENDAR_KEY } from '@/calendar/api'
import { timeAgo } from '@/lib/format'
import { PAYMENTS_KEY } from '@/lib/payments'
import {
  dismissNotification,
  INBOX_KEY,
  INBOX_MAX,
  markNotificationsRead,
  type AppNotification,
  type Inbox,
} from '../api'

/** The icon for each kind's first part (`tasks.status` → tasks). */
const ICONS: Record<string, LucideIcon> = {
  announcements: Megaphone,
  meetings: CalendarDays,
  tasks: ListChecks,
  followups: PhoneCall,
  reports: FileText,
  payments: IndianRupee,
}

/** The inbox in a right-side sheet, newest first. Opening one marks it read and goes to what it's about. */
export function NotificationsDrawer({
  open,
  inbox,
  limit,
  onShowMore,
  onClose,
}: {
  open: boolean
  inbox: UseQueryResult<Inbox>
  limit: number
  onShowMore: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const queryClient = useQueryClient()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const data = inbox.data
  const unread = data?.unreadCount ?? 0

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      setError(null)
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  /** Shows the change at once, saves it, then takes the server's word for it. */
  async function apply(change: (inbox: Inbox) => Inbox, save: () => Promise<void>, failure: string) {
    setError(null)
    await queryClient.cancelQueries({ queryKey: INBOX_KEY })
    queryClient.setQueriesData<Inbox>({ queryKey: INBOX_KEY }, (current) => current && change(current))
    try {
      await save()
    } catch {
      setError(failure)
    } finally {
      void queryClient.invalidateQueries({ queryKey: INBOX_KEY })
    }
  }

  const readNow = (item: AppNotification) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })

  function openItem(item: AppNotification) {
    if (!item.readAt) {
      void apply(
        (current) => ({
          ...current,
          unreadCount: Math.max(0, current.unreadCount - 1),
          items: current.items.map((row) => (row.id === item.id ? readNow(row) : row)),
        }),
        () => markNotificationsRead([item.id]),
        'Couldn’t mark it read. Try again.',
      )
    }
    if (!item.link) return
    // What it's about changed, so don't open it from the cache.
    void queryClient.invalidateQueries({ queryKey: CALENDAR_KEY })
    void queryClient.invalidateQueries({ queryKey: PAYMENTS_KEY })
    onClose()
    router.history.push(item.link)
  }

  const readAll = () =>
    apply(
      (current) => ({ ...current, unreadCount: 0, items: current.items.map(readNow) }),
      () => markNotificationsRead('all'),
      'Couldn’t mark them read. Try again.',
    )

  const dismiss = (item: AppNotification) =>
    apply(
      (current) => ({
        items: current.items.filter((row) => row.id !== item.id),
        total: Math.max(0, current.total - 1),
        unreadCount: Math.max(0, current.unreadCount - (item.readAt ? 0 : 1)),
      }),
      () => dismissNotification(item.id),
      'Couldn’t dismiss it. Try again.',
    )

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
            <p className="text-caption text-ink-3 tabular-nums" aria-live="polite">
              {unread ? `${unread} unread` : 'All caught up'}
            </p>
          </div>
          {unread > 0 && (
            <Button size="sm" variant="secondary" onClick={() => void readAll()}>
              <CheckCheck size={15} strokeWidth={2} aria-hidden />
              Mark all read
            </Button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
          >
            <X size={18} strokeWidth={1.9} />
          </button>
        </div>

        <div className="flex flex-1 flex-col overflow-y-auto bg-canvas">
          {error && (
            <div className="px-4 pt-4">
              <FormError message={error} />
            </div>
          )}
          {inbox.isPending ? (
            <div className="grid flex-1 place-items-center">
              <Loader label="Loading notifications" />
            </div>
          ) : !data ? (
            <div className="grid flex-1 place-items-center px-4 text-center">
              <div>
                <p className="text-body text-ink-2">Couldn’t load your notifications.</p>
                <Button size="sm" variant="secondary" className="mt-3" onClick={() => void inbox.refetch()}>
                  Try again
                </Button>
              </div>
            </div>
          ) : data.items.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="Nothing yet"
              description="Invitations, task updates and other news for you will show here."
            />
          ) : (
            <>
              <ul className="divide-y divide-line border-b border-line bg-surface">
                {data.items.map((item) => (
                  <Row key={item.id} item={item} onOpen={() => openItem(item)} onDismiss={() => void dismiss(item)} />
                ))}
              </ul>
              {data.total > data.items.length && (
                <div className="p-4 text-center">
                  {limit < INBOX_MAX ? (
                    <Button size="sm" variant="secondary" onClick={onShowMore} loading={inbox.isPlaceholderData}>
                      Show older
                    </Button>
                  ) : (
                    <p className="text-caption text-ink-3">
                      Showing the newest {INBOX_MAX}. Dismiss some to see older ones.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}

function Row({ item, onOpen, onDismiss }: { item: AppNotification; onOpen: () => void; onDismiss: () => void }) {
  const Icon = ICONS[item.kind.split('.')[0]] ?? Bell
  const unread = !item.readAt
  const more = item.itemCount - 1
  return (
    <li className="group relative flex hover:bg-surface-hover">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-start gap-3 py-3 pr-12 pl-4 text-left">
        <span
          aria-hidden
          className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-md ${
            unread ? 'bg-secondary-soft text-secondary-text' : 'bg-canvas text-ink-3'
          }`}
        >
          <Icon size={16} strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-2 text-body ${unread ? 'font-semibold text-ink' : 'text-ink-2'}`}>
            <span className="min-w-0 break-words">{item.title}</span>
            {unread && (
              <>
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-secondary" />
                <span className="sr-only">Unread</span>
              </>
            )}
          </span>
          {item.body && (
            <span className="mt-0.5 line-clamp-2 text-label break-words text-ink-2">
              {item.body}
              {more > 0 && ` and ${more} more`}
            </span>
          )}
          <span className="mt-1 block text-caption text-ink-3">
            {item.actorName ? `${item.actorName} · ` : ''}
            {timeAgo(item.createdAt)}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={`Dismiss: ${item.title}`}
        title="Dismiss"
        className="absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-md text-ink-3 hover:bg-canvas hover:text-ink"
      >
        <X size={15} strokeWidth={2} aria-hidden />
      </button>
    </li>
  )
}
