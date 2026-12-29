import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { PipelineKind } from '@/crm/types'
import type { CrmDealHistoryPage } from '@/crm/types'
import { api } from '@/lib/api'

export type CalendarEventType = 'announcement' | 'meeting' | 'task' | 'followup'
/** Announcements and meetings: derived from the time window on every read. */
export type TimeStatus = 'upcoming' | 'live' | 'ended' | 'cancelled'
/** Tasks: the workflow status (T1); failed and an ended hold follow the clock (T8). */
export type TaskStatus =
  | 'assigned'
  | 'progress'
  | 'on_review'
  | 'on_hold'
  | 'request_cancelation'
  | 'cancelled'
  | 'failed'
  | 'completed'
/** Follow-ups (docs/pipeline-module.md Part 6 F3): failed also follows the clock (F4). */
export type FollowupStatus = 'follow_up' | 'request_cancelation' | 'completed' | 'failed' | 'cancelled' | 'approved'
export type EffectiveStatus = TimeStatus | TaskStatus | FollowupStatus
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'

/** The workflow steps (backend `task-workflow.ts`). */
export type TaskAction =
  | 'start'
  | 'submit'
  | 'complete'
  | 'hold'
  | 'resume'
  | 'approve'
  | 'reject'
  | 'request_cancel'
  | 'approve_cancel'
  | 'decline_cancel'
  | 'withdraw_cancel'
  | 'cancel'
  | 'extend'
  | 'reopen'
  | 'request_extension'
  | 'approve_extension'
  | 'decline_extension'
  | 'withdraw_extension'
export type TaskField =
  | 'holdReason'
  | 'holdUntil'
  | 'cancelReason'
  | 'completionRemarks'
  | 'note'
  | 'deadline'
  | 'extensionUntil'
  | 'extensionReason'

/** A step the viewer may take now, with its inputs (the server decides). */
export interface AllowedTaskAction {
  action: TaskAction
  to: TaskStatus
  fields: Partial<Record<TaskField, 'required' | 'optional'>>
}

/** Follow-up steps (backend `followup-rules.ts`). */
export type FollowupAction =
  | 'complete'
  | 'fail'
  | 'failed_reason'
  | 'cancel'
  | 'request_cancel'
  | 'approve_cancel'
  | 'decline_cancel'
  | 'withdraw_cancel'
  | 'reschedule'
  | 'reopen'
  | 'approve'
  /** The assignee reports no one answered: it waits for approval like a completed one. */
  | 'no_answer'
  /** The creator or Owner cancels a No answer instead of approving it (optional reason). */
  | 'cancel_no_answer'
export type FollowupField = 'completionRemarks' | 'failedReason' | 'cancelReason' | 'dueAt' | 'reopenReason'

export interface AllowedFollowupAction {
  action: FollowupAction
  to: FollowupStatus
  fields: Partial<Record<FollowupField, 'required' | 'optional'>>
}

export interface CalendarPersonRef {
  id: string
  fullName: string
}

export interface CalendarEvent {
  id: string
  type: CalendarEventType
  title: string
  description: string | null
  /** Stored: scheduled | cancelled, a task's TaskStatus, or a follow-up's FollowupStatus. */
  status: 'scheduled' | 'cancelled' | TaskStatus | FollowupStatus
  effectiveStatus: EffectiveStatus
  startsAt: string
  endsAt: string
  /** Meeting only. */
  location: string | null
  visibility: 'open' | 'private' | null
  members: CalendarPersonRef[]
  isMember: boolean
  cancelReason: string | null
  version: number
  /** Null when the person who created it was deleted. */
  createdBy: string | null
  createdByName: string | null
  createdAt: string
  updatedAt: string
  permissions: {
    canEdit: boolean
    canCancel: boolean
    canRestore: boolean
    canDelete: boolean
    /** Task and follow-up: the steps the viewer may take. */
    actions: (AllowedTaskAction | AllowedFollowupAction)[]
  }
  /* ---- Task only (endsAt is the deadline) ---- */
  assigneeId: string | null
  assigneeName: string | null
  priority: TaskPriority | null
  previousStatus: TaskStatus | null
  holdReason: string | null
  holdUntil: string | null
  completionRemarks: string | null
  rejectCount: number
  extensionUntil: string | null
  extensionReason: string | null
  /* ---- Follow-up only (endsAt is the follow-up time) ---- */
  dealId: string | null
  clientName: string | null
  pipelineId: string | null
  pipelineName: string | null
  /** 'company' when the deal is an opportunity: the form and drawer say "Company". */
  pipelineKind: PipelineKind | null
  failedReason: string | null
  /** Why the Owner reopened it (optional). */
  reopenReason: string | null
  /** 'no_answer' when the assignee reported no answer; approving it marks the deal No answer. */
  outcome?: 'no_answer' | null
  /** The start of its due day in the company timezone: the assignee completes or fails it from then. */
  dueDayStart: string | null
}

export interface CalendarContext {
  /** The company timezone days are grouped by. */
  timezone: string
  /** Today's `YYYY-MM-DD` in that zone. */
  today: string
}

export interface CalendarPerson {
  id: string
  fullName: string
  role: 'owner' | 'manager' | 'staff'
}

export interface CalendarEventInput {
  title: string
  description?: string
  startsAt: string
  durationMinutes: number
  location?: string
  visibility?: 'open' | 'private'
  memberIds?: string[]
}

export interface TaskInput {
  title: string
  description?: string
  deadline: string
  assigneeId: string
  priority: TaskPriority
}

export interface FollowupInput {
  title: string
  description?: string
  dueAt: string
  dealId: string
  assigneeId: string
}

export interface FollowupDealOption {
  id: string
  clientName: string
  stageName: string
}

/** Everything under Calendar: invalidate after any change. */
export const CALENDAR_KEY = ['calendar'] as const

export const calendarContextQuery = () =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, 'context'],
    queryFn: () => api<CalendarContext>('/calendar/context'),
    staleTime: 5 * 60_000,
  })

/** Events overlapping [from, to) (ISO instants, at most 62 days apart). */
export const calendarRangeQuery = (from: string, to: string) =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, 'range', from, to],
    queryFn: () =>
      api<{ items: CalendarEvent[]; truncated: boolean }>(
        `/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      ),
    placeholderData: keepPreviousData,
    // Statuses flip in the browser (lib/live-status); this only picks up other people's
    // changes. Kept rare so the free-tier database can sleep; returning to the tab refreshes too.
    refetchInterval: 5 * 60_000,
  })

export const calendarEventQuery = (id: string) =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, 'one', id],
    queryFn: () => api<CalendarEvent>(`/calendar/${id}`),
    retry: false,
  })

/**
 * People who can open the Calendar; server-side search. `assign` narrows it to
 * whom the viewer may give a task (owner: anyone; manager: staff and self).
 */
export const calendarPeopleQuery = (query: string, purpose: 'invite' | 'assign' = 'invite') =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, 'people', purpose, query],
    queryFn: () =>
      api<{ items: CalendarPerson[] }>(
        `/calendar/people?limit=20&for=${purpose}&q=${encodeURIComponent(query)}`,
      ).then((r) => r.items),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })

export const createCalendarEvent = (
  body:
    | (CalendarEventInput & { type: 'announcement' | 'meeting' })
    | (TaskInput & { type: 'task' })
    | (FollowupInput & { type: 'followup' }),
) => api<CalendarEvent>('/calendar', { method: 'POST', body: JSON.stringify(body) })

/* ---- Follow-up form (docs/pipeline-module.md Part 6 §3): pipeline → assignee → client ---- */

export const followupPipelinesQuery = () =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, 'followup', 'pipelines'],
    queryFn: () => api<{ items: { id: string; name: string; kind: PipelineKind }[]; selfOnly: boolean }>(
        '/calendar/followup/pipelines',
      ),
    staleTime: 60_000,
  })

export const followupAssigneesQuery = (pipelineId: string) =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, 'followup', 'assignees', pipelineId],
    queryFn: () =>
      api<{ items: CalendarPerson[]; selfOnly: boolean }>(
        `/calendar/followup/assignees?pipelineId=${encodeURIComponent(pipelineId)}`,
      ),
    staleTime: 60_000,
  })

export const followupDealsQuery = (pipelineId: string, assigneeId: string, query: string) =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, 'followup', 'deals', pipelineId, assigneeId, query],
    queryFn: () =>
      api<{ items: FollowupDealOption[] }>(
        `/calendar/followup/deals?pipelineId=${encodeURIComponent(pipelineId)}&assigneeId=${encodeURIComponent(
          assigneeId,
        )}&q=${encodeURIComponent(query)}`,
      ).then((r) => r.items),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })

/** One follow-up's History tab: its own entries from the deal's history, newest first (one page). */
export const followupHistoryQuery = (eventId: string) =>
  infiniteQueryOptions({
    queryKey: [...CALENDAR_KEY, 'event', eventId, 'history'],
    queryFn: () => api<CrmDealHistoryPage>(`/calendar/${encodeURIComponent(eventId)}/history`),
    initialPageParam: '',
    getNextPageParam: (last: CrmDealHistoryPage) => last.nextCursor ?? undefined,
  })

/** One entry of a task's own log (its History tab). */
export interface TaskLogEntry {
  id: string
  action: string
  actorId: string | null
  /** The actor as they're called now; null for the system or a deleted user. */
  actorName: string | null
  fromStatus: string | null
  toStatus: string | null
  reason: string | null
  /** `step` (which step it was), the new `deadline` / `holdUntil` / `extensionUntil`, and on edits `changes`. */
  meta: {
    step?: string
    deadline?: string
    holdUntil?: string
    extensionUntil?: string
    changed?: string[]
    changes?: Partial<Record<'title' | 'description' | 'priority' | 'deadline' | 'assignee', { from: string | null; to: string | null }>>
    automatic?: boolean
  } | null
  /** On an assignee change: who it was with before, and after. */
  assigneeFromName: string | null
  assigneeToName: string | null
  createdAt: string
}

/** A task's History tab: its own log, newest first (one page). */
export const taskHistoryQuery = (eventId: string) =>
  infiniteQueryOptions({
    queryKey: [...CALENDAR_KEY, 'event', eventId, 'history'],
    queryFn: () =>
      api<{ items: TaskLogEntry[]; nextCursor: string | null }>(`/calendar/${encodeURIComponent(eventId)}/history`),
    initialPageParam: '',
    getNextPageParam: (last: { nextCursor: string | null }) => last.nextCursor ?? undefined,
  })

/** One deal's follow-ups (the deal drawer): open first, then the rest. */
export const dealFollowupsQuery = (dealId: string) =>
  queryOptions({
    queryKey: [...CALENDAR_KEY, 'deal', dealId],
    queryFn: () =>
      api<{ items: CalendarEvent[] }>(`/calendar/followup/deal/${encodeURIComponent(dealId)}`).then((r) => r.items),
  })

/** An edit: title, notes, time (a reschedule), or another person and client (picked as when creating). */
export const updateFollowup = (
  id: string,
  body: Partial<Pick<FollowupInput, 'title' | 'description' | 'dueAt' | 'assigneeId' | 'dealId'>> & {
    version: number
  },
) => api<CalendarEvent>(`/calendar/${id}`, { method: 'PATCH', body: JSON.stringify(body) })

/** One follow-up step with its input. */
export const stepFollowup = (
  id: string,
  version: number,
  action: FollowupAction,
  input: Partial<Record<FollowupField, string>>,
) => api<CalendarEvent>(`/calendar/${id}`, { method: 'PATCH', body: JSON.stringify({ version, action, ...input }) })

export const updateTask = (id: string, body: Partial<TaskInput> & { version: number }) =>
  api<CalendarEvent>(`/calendar/${id}`, { method: 'PATCH', body: JSON.stringify(body) })

/** One workflow step with its inputs. */
export const stepTask = (id: string, version: number, action: TaskAction, input: Partial<Record<TaskField, string>>) =>
  api<CalendarEvent>(`/calendar/${id}`, { method: 'PATCH', body: JSON.stringify({ version, action, ...input }) })

export const updateCalendarEvent = (id: string, body: Partial<CalendarEventInput> & { version: number }) =>
  api<CalendarEvent>(`/calendar/${id}`, { method: 'PATCH', body: JSON.stringify(body) })

export const cancelCalendarEvent = (id: string, version: number, reason?: string) =>
  api<CalendarEvent>(`/calendar/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ version, action: 'cancel', reason: reason || undefined }),
  })

/** Brings a cancelled event back to upcoming (only while its start is still ahead). */
export const restoreCalendarEvent = (id: string, version: number) =>
  api<CalendarEvent>(`/calendar/${id}`, { method: 'PATCH', body: JSON.stringify({ version, action: 'restore' }) })

export const deleteCalendarEvent = (id: string) => api<void>(`/calendar/${id}`, { method: 'DELETE' })

export const TYPE_LABEL: Record<CalendarEventType, string> = {
  announcement: 'Announcement',
  meeting: 'Meeting',
  task: 'Task',
  followup: 'Follow-up',
}

export const STATUS_LABEL: Record<EffectiveStatus, string> = {
  upcoming: 'Upcoming',
  live: 'Live now',
  ended: 'Ended',
  cancelled: 'Cancelled',
  assigned: 'Assigned',
  progress: 'In progress',
  on_review: 'In review',
  on_hold: 'On hold',
  request_cancelation: 'Cancel requested',
  failed: 'Failed',
  completed: 'Completed',
  follow_up: 'Follow-up',
  approved: 'Approved',
}

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}
