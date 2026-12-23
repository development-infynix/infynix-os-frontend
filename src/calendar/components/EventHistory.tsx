import { useInfiniteQuery } from '@tanstack/react-query'
import {
  Ban,
  CalendarClock,
  CircleCheck,
  CirclePause,
  CirclePlay,
  History,
  Pencil,
  RotateCcw,
  Send,
  Undo2,
  UserRoundPen,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { describeDealLog, HistoryTimeline, isAutomaticDealLog, type DescribedEntry } from '@/crm/components/DealHistory'
import {
  followupHistoryQuery,
  PRIORITY_LABEL,
  STATUS_LABEL,
  taskHistoryQuery,
  type EffectiveStatus,
  type TaskLogEntry,
  type TaskPriority,
} from '../api'
import { formatStampIn } from '../lib/zoned'

/** A follow-up's History tab: only its own entries (from the deal's history), newest first. */
export function FollowupHistory({ eventId }: { eventId: string }) {
  const history = useInfiniteQuery(followupHistoryQuery(eventId))
  return (
    <HistoryTimeline
      history={history}
      label="Follow-up history"
      describe={describeDealLog}
      automatic={isAutomaticDealLog}
    />
  )
}

/** A task's History tab: its own log, newest first, edits field by field. */
export function TaskHistory({ eventId, timezone }: { eventId: string; timezone: string }) {
  const history = useInfiniteQuery(taskHistoryQuery(eventId))
  return (
    <HistoryTimeline
      history={history}
      label="Task history"
      describe={(log) => describeTaskLog(log, timezone)}
      automatic={(log) => !log.actorId}
    />
  )
}

const Strong = ({ children }: { children: ReactNode }) => <span className="font-medium text-ink">{children}</span>

const who = (log: TaskLogEntry) => <Strong>{log.actorName ?? (log.actorId ? 'A deleted user' : 'The system')}</Strong>

const status = (value: string | null | undefined) =>
  value ? <Strong>{STATUS_LABEL[value as EffectiveStatus] ?? value}</Strong> : null

function Quote({ label, text }: { label: string; text: string | null | undefined }) {
  if (!text) return null
  return (
    <div className="mt-2 rounded-lg bg-canvas px-3 py-2">
      <p className="text-micro font-semibold tracking-wide text-ink-3 uppercase">{label}</p>
      <p className="mt-0.5 text-label leading-5 break-words whitespace-pre-wrap text-ink-2">{text}</p>
    </div>
  )
}

/** "from A to B" lines for an edit, one per field. */
function Changes({ log, timezone }: { log: TaskLogEntry; timezone: string }) {
  const changes = log.meta?.changes
  if (!changes) return null
  const when = (iso: string | null) => (iso ? formatStampIn(iso, timezone) : 'none')
  const rows: ReactNode[] = []
  if (changes.title) {
    rows.push(
      <li key="title">
        Title: <s className="text-ink-3">{changes.title.from}</s> → <Strong>{changes.title.to}</Strong>
      </li>,
    )
  }
  if (changes.priority) {
    rows.push(
      <li key="priority">
        Priority: {PRIORITY_LABEL[changes.priority.from as TaskPriority] ?? changes.priority.from} →{' '}
        <Strong>{PRIORITY_LABEL[changes.priority.to as TaskPriority] ?? changes.priority.to}</Strong>
      </li>,
    )
  }
  if (changes.deadline) {
    rows.push(
      <li key="deadline" className="tabular-nums">
        Deadline: {when(changes.deadline.from)} → <Strong>{when(changes.deadline.to)}</Strong>
      </li>,
    )
  }
  if (changes.assignee) {
    rows.push(
      <li key="assignee">
        Assigned to: {log.assigneeFromName ?? 'a deleted user'} →{' '}
        <Strong>{log.assigneeToName ?? 'a deleted user'}</Strong>
      </li>,
    )
  }
  if (changes.description) rows.push(<li key="description">Details updated</li>)
  return rows.length ? <ul className="mt-2 flex flex-col gap-1 text-label text-ink-2">{rows}</ul> : null
}

/** One task log entry as a sentence (the step names come from backend task-workflow.ts). */
function describeTaskLog(log: TaskLogEntry, timezone: string): DescribedEntry {
  const meta = log.meta ?? {}
  const at = (iso: string | undefined) => (iso ? <Strong>{formatStampIn(iso, timezone)}</Strong> : null)
  const entry = (icon: LucideIcon, text: ReactNode, extra?: ReactNode): DescribedEntry => ({ icon, text, extra })

  switch (log.action) {
    case 'created':
      return entry(CircleCheck, <>{who(log)} created the task</>)
    case 'status_changed':
      switch (meta.step) {
        case 'start':
          return entry(CirclePlay, <>{who(log)} started the task</>)
        case 'submit':
          return entry(Send, <>{who(log)} sent the task for review</>)
        case 'complete':
          return entry(CircleCheck, <>{who(log)} completed the task</>)
        case 'approve':
          return entry(CircleCheck, <>{who(log)} approved the task</>)
        default:
          return entry(
            History,
            <>
              {who(log)} moved the task from {status(log.fromStatus)} to {status(log.toStatus)}
            </>,
          )
      }
    case 'rejected':
      return entry(Undo2, <>{who(log)} sent the task back</>, <Quote label="Reason" text={log.reason} />)
    case 'hold_set':
      return entry(
        CirclePause,
        <>
          {who(log)} put the task on hold{meta.holdUntil && <> until {at(meta.holdUntil)}</>}
        </>,
        <Quote label="Reason" text={log.reason} />,
      )
    case 'hold_lifted':
      return entry(CirclePlay, <>{who(log)} lifted the hold</>)
    case 'cancel_requested':
      return entry(Ban, <>{who(log)} asked to cancel the task</>, <Quote label="Reason" text={log.reason} />)
    case 'cancel_approved':
      return entry(
        Ban,
        <>{who(log)} allowed the cancel: the task is cancelled</>,
        <Quote label="Reason" text={log.reason} />,
      )
    case 'cancel_declined':
      return entry(RotateCcw, <>{who(log)} declined the request to cancel</>)
    case 'cancel_withdrawn':
      return entry(RotateCcw, <>{who(log)} withdrew the request to cancel</>)
    case 'cancelled':
      return entry(Ban, <>{who(log)} cancelled the task</>, <Quote label="Reason" text={log.reason} />)
    case 'extension_requested':
      return entry(
        CalendarClock,
        <>
          {who(log)} asked to extend the deadline{meta.extensionUntil && <> to {at(meta.extensionUntil)}</>}
        </>,
        <Quote label="Reason" text={log.reason} />,
      )
    case 'extension_declined':
      return entry(RotateCcw, <>{who(log)} declined the extension</>)
    case 'extension_withdrawn':
      return entry(RotateCcw, <>{who(log)} withdrew the extension request</>)
    case 'deadline_extended':
      return entry(
        CalendarClock,
        <>
          {who(log)} {meta.step === 'approve_extension' ? 'approved the extension' : 'extended the deadline'}
          {meta.deadline && <>: due {at(meta.deadline)}</>}
        </>,
      )
    case 'reopened':
      return entry(
        RotateCcw,
        <>
          {who(log)} reopened the task{meta.deadline && <>, due {at(meta.deadline)}</>}
        </>,
      )
    case 'reassigned':
      return entry(
        UserRoundPen,
        <>
          {who(log)} reassigned the task
          {log.assigneeToName && (
            <>
              {' '}
              to <Strong>{log.assigneeToName}</Strong>
            </>
          )}
        </>,
        <Changes log={log} timezone={timezone} />,
      )
    case 'updated':
      return entry(Pencil, <>{who(log)} edited the task</>, <Changes log={log} timezone={timezone} />)
    case 'failed':
      return entry(Ban, <>The task failed: its deadline passed</>)
    default:
      return entry(
        History,
        log.toStatus && log.toStatus !== log.fromStatus ? (
          <>
            {who(log)} moved the task to {status(log.toStatus)}
          </>
        ) : (
          <>{who(log)} changed the task</>
        ),
      )
  }
}
