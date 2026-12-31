import { useQuery } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { useState } from 'react'
import { INBOX_STEP, inboxQuery } from '../api'
import { NotificationsDrawer } from './NotificationsDrawer'

/** The header's bell: the unread count, and the inbox in a drawer. */
export function NotificationsBell() {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(INBOX_STEP)
  const inbox = useQuery(inboxQuery(limit))
  const unread = inbox.data?.unreadCount ?? 0

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
          void inbox.refetch()
        }}
        aria-haspopup="dialog"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        title="Notifications"
        className="relative grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-ink-2 transition-[color,background-color,scale] duration-150 ease-out hover:bg-surface-hover hover:text-ink active:scale-95"
      >
        <Bell size={17} strokeWidth={1.75} />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute top-0.5 right-0 grid h-4 min-w-4 place-items-center rounded-full bg-secondary px-1 text-[10px] leading-none font-semibold text-surface tabular-nums ring-2 ring-surface"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <NotificationsDrawer
        open={open}
        inbox={inbox}
        limit={limit}
        onShowMore={() => setLimit((current) => current + INBOX_STEP)}
        onClose={() => {
          setOpen(false)
          setLimit(INBOX_STEP)
        }}
      />
    </>
  )
}
