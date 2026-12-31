import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api'

/** One line in the bell's drawer (backend docs/notification-plan.md §7). */
export interface AppNotification {
  id: string
  /** The event, like `tasks.status`: also the Owner's switch for it. */
  kind: string
  title: string
  body: string | null
  /** A path in the app, or null when there's nothing to open. */
  link: string | null
  /** More than 1 when a bulk change was folded into one notification. */
  itemCount: number
  actorId: string | null
  actorName: string | null
  readAt: string | null
  createdAt: string
}

export interface Inbox {
  items: AppNotification[]
  total: number
  unreadCount: number
}

export const NOTIFICATIONS_KEY = ['notifications'] as const
export const INBOX_KEY = [...NOTIFICATIONS_KEY, 'inbox'] as const
export const INBOX_STEP = 20
/** The most the server returns at once. */
export const INBOX_MAX = 100

/**
 * The newest `limit` notifications with the unread count. Refreshed every 5
 * minutes while the tab is visible, as the Calendar is (more often would keep
 * the free-tier database awake), and on coming back to the tab.
 */
export const inboxQuery = (limit: number) =>
  queryOptions({
    queryKey: [...INBOX_KEY, limit],
    queryFn: () => api<Inbox>(`/notifications?limit=${limit}`),
    placeholderData: keepPreviousData,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
  })

/** Marks these read, or everything with 'all'. */
export const markNotificationsRead = (which: string[] | 'all') =>
  api<void>('/notifications/read', {
    method: 'POST',
    body: JSON.stringify(which === 'all' ? { all: true } : { ids: which }),
  })

export const dismissNotification = (id: string) => api<void>(`/notifications/${id}`, { method: 'DELETE' })

/** A company-wide on/off choice (Owner only). */
export interface NotificationSwitch {
  key: string
  enabled: boolean
}

export const SWITCHES_KEY = [...NOTIFICATIONS_KEY, 'switches'] as const

export const switchesQuery = () =>
  queryOptions({
    queryKey: SWITCHES_KEY,
    queryFn: () => api<{ items: NotificationSwitch[] }>('/notifications/switches').then((r) => r.items),
  })

export const setNotificationSwitch = (key: string, enabled: boolean) =>
  api<NotificationSwitch>(`/notifications/switches/${key}`, { method: 'PATCH', body: JSON.stringify({ enabled }) })
