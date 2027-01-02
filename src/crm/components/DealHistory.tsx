import { useInfiniteQuery, type InfiniteData, type UseInfiniteQueryResult } from '@tanstack/react-query'
import {
  ChevronDown,
  ArrowRightLeft,
  BadgeCheck,
  Ban,
  CalendarClock,
  CircleCheck,
  CircleAlert,
  CircleX,
  Copy,
  CopyPlus,
  FileText,
  Flag,
  History,
  PhoneCall,
  RotateCcw,
  Send,
  Trash2,
  MessageSquareText,
  MoveRight,
  PencilLine,
  Plus,
  UserRound,
  type LucideIcon,
  IndianRupee,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/Button'
import { Loader } from '@/components/Loader'
import { crmDealHistoryQuery, type DealHistoryFilter } from '@/lib/crm'
import { formatDay, formatMoney, METHOD_LABEL, type PaymentMethod } from '@/lib/payments'
import { formatStamp } from '@/reports/lib/format'
import { DEAL_STATUS } from '@/lib/dealStatus'
import type { AssignmentRule, CrmDealLog, CrmDealPerson, CrmDealPlace, DealStatus } from '../types'
import { VoidPaymentAction } from './DealPayments'

const RULE_LABEL: Record<AssignmentRule, string> = {
  creator: 'creator rule',
  manual: 'by hand',
  round_robin: 'round robin',
  single_user: 'single user',
}

const Strong = ({ children }: { children: ReactNode }) => <span className="font-medium text-ink">{children}</span>

const place = (p: CrmDealPlace | CrmDealPerson | string | null | undefined) => {
  const at = p as CrmDealPlace | null | undefined
  return (
    <Strong>
      {at?.pipelineName ?? 'a deleted pipeline'} › {at?.stageName ?? 'a deleted stage'}
    </Strong>
  )
}
const stage = (p: CrmDealPlace | CrmDealPerson | string | null | undefined) => (
  <Strong>{(p as CrmDealPlace | null | undefined)?.stageName ?? 'a deleted stage'}</Strong>
)
const person = (p: CrmDealPlace | CrmDealPerson | string | null | undefined) => (
  <Strong>{(p as CrmDealPerson | null | undefined)?.name ?? 'a removed person'}</Strong>
)

/** Who did it: their name, or "Automatically" for changes no person started. */
function who(log: CrmDealLog): ReactNode {
  if (!log.actorName) return log.details.automatic ? 'Automatically,' : 'Someone'
  return <Strong>{log.actorName}</Strong>
}

/** The owner a rule picked on arrival, as a trailing clause. */
function assignedClause(owner: CrmDealPerson | null | undefined, rule: AssignmentRule | null | undefined) {
  if (!owner) return null
  return (
    <>
      , assigned to {person(owner)}
      {rule && rule !== 'manual' ? ` (${RULE_LABEL[rule]})` : ''}
    </>
  )
}

/** How a new deal arrived: by hand, from Clients, or from a named import. */
function originClause(origin: CrmDealLog['details']['origin'], importName: string | null | undefined) {
  if (origin === 'form') return 'by hand '
  if (origin === 'clients') return 'from Clients '
  if (origin === 'companies') return 'from Companies '
  if (origin === 'import') return importName ? <>from the import {<Strong>“{importName}”</Strong>} </> : 'from an import '
  return null
}

/** A follow-up named in a sentence: “Call about the quote”. */
const followup = (d: CrmDealLog['details']) => <Strong>“{d.title ?? 'Follow-up'}”</Strong>
const when = (iso: string | null | undefined) =>
  iso ? <Strong>{formatStamp(iso)}</Strong> : <Strong>an unknown time</Strong>

/** A quoted note under an entry: notes, an outcome, a reason. */
function Quote({ label, text }: { label: string; text: string | null | undefined }) {
  if (!text) return null
  return (
    <div className="mt-1.5 rounded-lg bg-canvas px-3 py-2">
      <p className="text-caption text-ink-3">{label}</p>
      <p className="text-label leading-6 break-words whitespace-pre-wrap text-ink-2">{text}</p>
    </div>
  )
}

/**
 * A remarks entry's text, folded away behind "Show remarks" so the timeline
 * stays short: the remarks as saved then, and the text they replaced.
 */
function RemarksDetails({ text, previous }: { text?: string | null; previous?: string | null }) {
  const [open, setOpen] = useState(false)
  if (!text && !previous) return null
  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="inline-flex cursor-pointer items-center gap-1 rounded-md text-caption font-medium text-secondary-text hover:underline"
      >
        {open ? 'Hide remarks' : 'Show remarks'}
        <ChevronDown
          size={14}
          strokeWidth={2}
          aria-hidden
          className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <>
          <Quote label="Remarks" text={text} />
          <Quote label="Previous remarks" text={previous} />
        </>
      )}
    </div>
  )
}

/** Follow-up entries (docs/pipeline-module.md Part 6 F10). */
function describeFollowup(log: CrmDealLog): DescribedEntry | null {
  const d = log.details
  // Done by the system (the clock, or the deal's owner changing), not by a person's choice.
  const auto = d.automatic === true
  switch (log.action) {
    case 'followup_scheduled':
      return {
        icon: PhoneCall,
        text: (
          <>
            {who(log)} scheduled a follow-up {followup(d)} for {when(d.dueAt)}
            {d.assignee && <>, assigned to {person(d.assignee)}</>}
          </>
        ),
        extra: <Quote label="Notes" text={d.notes} />,
      }
    case 'followup_rescheduled':
      return {
        icon: CalendarClock,
        text: (
          <>
            {who(log)} rescheduled the follow-up {followup(d)}
            {typeof d.from === 'string' && <> from {when(d.from)}</>} to {when(d.dueAt)}
          </>
        ),
      }
    case 'followup_edited':
      return {
        icon: PencilLine,
        text: (
          <>
            {who(log)} edited the follow-up {followup(d)}
            {d.fields?.length ? ` (${d.fields.join(' and ')})` : ''}
          </>
        ),
      }
    case 'followup_reassigned':
      return {
        icon: UserRound,
        text: auto ? (
          <>
            The follow-up {followup(d)} moved from {person(d.from as CrmDealPerson)} to {person(d.to as CrmDealPerson)}{' '}
            with the deal
          </>
        ) : (
          <>
            {who(log)} reassigned the follow-up {followup(d)} from {person(d.from as CrmDealPerson)} to{' '}
            {person(d.to as CrmDealPerson)}
          </>
        ),
      }
    case 'followup_completed':
      return {
        icon: CircleCheck,
        text: (
          <>
            {who(log)} {d.outcome === 'no_answer' ? 'got no answer on' : 'completed'} the follow-up {followup(d)}
          </>
        ),
        extra: <Quote label={d.outcome === 'no_answer' ? 'Notes' : 'Outcome'} text={d.remarks} />,
      }
    case 'followup_approved':
      return {
        icon: BadgeCheck,
        text: (
          <>
            {who(log)} approved the follow-up {followup(d)}
            {d.assignee && <> by {person(d.assignee)}</>}
            {d.outcome === 'no_answer' && <>: no answer</>}
          </>
        ),
        extra: (
          <>
            <Quote label="Notes" text={d.notes} />
            <Quote label="Outcome" text={d.remarks} />
          </>
        ),
      }
    case 'followup_failed':
      return {
        icon: CircleX,
        text:
          auto && !log.actorName ? (
            <>The follow-up {followup(d)} failed: its time passed without an outcome</>
          ) : (
            <>
              {who(log)} marked the follow-up {followup(d)} as failed
            </>
          ),
        extra: <Quote label="Why it failed" text={d.reason} />,
        tone: 'danger',
      }
    case 'followup_failed_reason':
      return {
        icon: CircleX,
        text: (
          <>
            {who(log)} said why the follow-up {followup(d)} failed
          </>
        ),
        extra: <Quote label="Why it failed" text={d.reason} />,
      }
    case 'followup_cancelled':
      return {
        icon: Ban,
        text: auto ? (
          <>The follow-up {followup(d)} was cancelled automatically</>
        ) : (
          <>
            {who(log)} cancelled the follow-up {followup(d)}
          </>
        ),
        extra: <Quote label="Reason" text={d.reason} />,
      }
    case 'followup_reopened':
      return {
        icon: RotateCcw,
        text: (
          <>
            {who(log)} reopened the follow-up {followup(d)} for {when(d.dueAt)}
          </>
        ),
        extra: <Quote label="Why reopened" text={d.reason} />,
      }
    case 'followup_moved_away':
      return {
        icon: ArrowRightLeft,
        text: (
          <>
            {who(log)} moved the follow-up {followup(d)} to <Strong>{d.toClient ?? 'another client'}</Strong>
          </>
        ),
      }
    case 'followup_moved_here':
      return {
        icon: PhoneCall,
        text: (
          <>
            {who(log)} moved the follow-up {followup(d)} here from <Strong>{d.fromClient ?? 'another client'}</Strong>,
            due {when(d.dueAt)}
            {d.assignee && <>, assigned to {person(d.assignee)}</>}
          </>
        ),
        extra: <Quote label="Notes" text={d.notes} />,
      }
    case 'followup_cancel_requested':
      return {
        icon: Ban,
        text: (
          <>
            {who(log)} asked to cancel the follow-up {followup(d)}
          </>
        ),
        extra: <Quote label="Reason" text={d.reason} />,
      }
    case 'followup_cancel_declined':
      return {
        icon: RotateCcw,
        text: (
          <>
            {who(log)} declined the request to cancel the follow-up {followup(d)}
          </>
        ),
      }
    case 'followup_cancel_withdrawn':
      return {
        icon: RotateCcw,
        text: (
          <>
            {who(log)} withdrew the request to cancel the follow-up {followup(d)}
          </>
        ),
      }
    case 'followup_deleted':
      return {
        icon: Trash2,
        text: (
          <>
            {who(log)} deleted the follow-up {followup(d)}
          </>
        ),
      }
    default:
      return null
  }
}

/** Each entry as an icon, a sentence and any extra block underneath. */
function describe(log: CrmDealLog): DescribedEntry {
  const d = log.details
  const forFollowup = describeFollowup(log)
  if (forFollowup) return forFollowup
  switch (log.action) {
    case 'status_changed': {
      const from = DEAL_STATUS[(d.from as DealStatus | undefined) ?? 'new']?.label ?? 'New'
      const to = (d.to as unknown as DealStatus | undefined) ?? 'active'
      const toLabel = DEAL_STATUS[to]?.label ?? to
      const reopened = to === 'reopened'
      return {
        icon: reopened ? RotateCcw : to === 'won' ? BadgeCheck : to === 'lost' || to === 'disqualified' ? CircleX : Flag,
        text: reopened ? (
          <>
            {who(log)} reopened this deal (it was <Strong>{from}</Strong>)
          </>
        ) : (
          <>
            {who(log)} changed the status from <Strong>{from}</Strong> to <Strong>{toLabel}</Strong>
          </>
        ),
        extra: <Quote label={reopened ? 'Why reopened' : 'Why'} text={d.reason} />,
        tone: to === 'lost' || to === 'disqualified' ? 'danger' : undefined,
      }
    }
    case 'payment_overdue':
      return {
        icon: CircleAlert,
        text: (
          <>
            <Strong>{formatMoney(d.amount ?? 0)}</Strong> for <Strong>“{d.title ?? 'Payment'}”</Strong>
            {d.cycleNo && d.cycleCount && d.cycleCount > 1 ? ` (${d.cycleNo} of ${d.cycleCount})` : ''} went overdue: it
            wasn’t paid by its due date
          </>
        ),
        stamp: d.dueOn ? `Due ${formatDay(d.dueOn)}` : undefined,
        tone: 'danger',
      }
    case 'payment_recorded':
    case 'payment_voided': {
      const what = (
        <>
          <Strong>{formatMoney(d.amount ?? 0)}</Strong> for <Strong>“{d.title ?? 'Payment'}”</Strong>
          {d.cycleNo && d.cycleCount && d.cycleCount > 1 ? ` (${d.cycleNo} of ${d.cycleCount})` : ''}
        </>
      )
      const how = [
        d.paidOn ? `Paid on ${formatDay(d.paidOn)}` : null,
        d.method ? (METHOD_LABEL[d.method as PaymentMethod] ?? d.method) : null,
        d.reference ? `Ref. ${d.reference}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
      return log.action === 'payment_recorded'
        ? {
            icon: IndianRupee,
            text: (
              <>
                {who(log)} recorded {what}
              </>
            ),
            extra: how ? <p className="mt-1 text-caption text-ink-3 tabular-nums">{how}</p> : undefined,
          }
        : {
            icon: IndianRupee,
            text: (
              <>
                {who(log)} voided the payment of {what}
              </>
            ),
            extra: <Quote label="Reason" text={d.reason} />,
          }
    }
    case 'created':
      return d.backfilled
        ? { icon: Plus, text: <>{who(log)} added this deal</> }
        : {
            icon: Plus,
            text: (
              <>
                {who(log)} added this deal {originClause(d.origin, d.importName)}to {place(d.to)}
                {assignedClause(d.owner, d.rule)}
              </>
            ),
          }
    case 'stage_changed':
      return {
        icon: MoveRight,
        text: (
          <>
            {who(log)} moved this deal from {stage(d.from)} to {stage(d.to)}
          </>
        ),
      }
    case 'moved': {
      const ownerChanged = (d.ownerFrom?.id ?? null) !== (d.owner?.id ?? null)
      return {
        icon: ArrowRightLeft,
        text: (
          <>
            {who(log)} moved this deal from {place(d.from)} to {place(d.to)}
          </>
        ),
        extra:
          ownerChanged || d.paymentRuleFrom || d.paymentRuleTo ? (
            <div className="mt-1 flex flex-col gap-0.5 text-label text-ink-2">
              {ownerChanged && (
                <p>
                  Owner: {d.ownerFrom ? person(d.ownerFrom) : 'Unassigned'} → {d.owner ? person(d.owner) : 'Unassigned'}
                  {d.owner && d.rule && d.rule !== 'manual' ? ` (${RULE_LABEL[d.rule]})` : ''}
                </p>
              )}
              {d.paymentRuleFrom && (
                <p>
                  Left the payment rule <Strong>“{d.paymentRuleFrom.title}”</Strong>
                  <span className="tabular-nums">
                    {' '}
                    ({d.paymentRuleFrom.paid} of {d.paymentRuleFrom.cycleCount} paid)
                  </span>
                </p>
              )}
              {(d.paymentRuleFrom || d.paymentRuleTo) && (
                <p>
                  {d.paymentRuleTo ? (
                    <>
                      Now under the payment rule <Strong>“{d.paymentRuleTo.title}”</Strong>
                    </>
                  ) : (
                    'No payment rule in the new pipeline'
                  )}
                </p>
              )}
            </div>
          ) : undefined,
      }
    }
    case 'added_to_pipeline':
      return {
        icon: CopyPlus,
        text: (
          <>
            {who(log)} added this deal to {place(d.to)} as a new deal
          </>
        ),
      }
    case 'copied_from':
      return {
        icon: Copy,
        text: (
          <>
            {who(log)} added this deal to {place(d.to)} from {place(d.from)}
            {assignedClause(d.owner, d.rule)}
          </>
        ),
      }
    case 'owner_changed': {
      const from = d.from as CrmDealPerson | null | undefined
      const to = d.to as CrmDealPerson | null | undefined
      if (d.source === 'access_removed') {
        return {
          icon: UserRound,
          text: <>Unassigned automatically: {person(from)} no longer has access to this pipeline</>,
        }
      }
      const how = d.source && d.source !== 'manual' && to ? ` (${RULE_LABEL[d.source]})` : ''
      return {
        icon: UserRound,
        text: !to ? (
          <>
            {who(log)} unassigned this deal from {person(from)}
          </>
        ) : !from ? (
          <>
            {who(log)} assigned this deal to {person(to)}
            {how}
          </>
        ) : (
          <>
            {who(log)} reassigned this deal from {person(from)} to {person(to)}
            {how}
          </>
        ),
      }
    }
    case 'remarks_updated':
      return {
        icon: MessageSquareText,
        text: d.previous ? (
          <>
            {who(log)} {d.cleared ? 'cleared' : 'updated'} the remarks
          </>
        ) : (
          <>{who(log)} added remarks</>
        ),
        // The text itself comes in DealHistory (the log keeps only what was replaced).
        extra: d.previous ? <RemarksDetails previous={d.previous} /> : undefined,
      }
    case 'client_edited':
    case 'company_edited': {
      const c = d.changes ?? {}
      const isCompany = log.action === 'company_edited'
      const labels = {
        name: 'Name',
        contactName: 'Contact person',
        website: 'Website',
        email: 'Email',
        phone: isCompany ? 'Contact phone' : 'Phone',
      } as const
      const rows = (['name', 'contactName', 'website', 'email', 'phone'] as const).flatMap((key) => {
        const change = c[key]
        return change ? [{ key, label: labels[key], ...change }] : []
      })
      return {
        icon: PencilLine,
        text: <>{who(log)} edited the {log.action === 'company_edited' ? 'company' : 'client'}’s details</>,
        extra: (
          <ul className="mt-1.5 flex flex-col gap-0.5 rounded-lg bg-canvas px-3 py-2 text-label text-ink-2">
            {rows.map((row) => (
              <li key={row.key} className="break-words">
                <span className="text-ink-3">{row.label}:</span> {row.from || <em>empty</em>} →{' '}
                <span className="text-ink">{row.to || <em>empty</em>}</span>
              </li>
            ))}
            {c.details && <li className="text-ink-3">Custom details changed</li>}
          </ul>
        ),
      }
    }
    case 'proposal_created':
    case 'proposal_sent':
    case 'proposal_reopened':
    case 'proposal_accepted':
    case 'proposal_declined': {
      const [icon, verb] = {
        proposal_created: [FileText, 'created'],
        proposal_sent: [Send, 'sent'],
        proposal_reopened: [RotateCcw, 'reopened to revise'],
        proposal_accepted: [BadgeCheck, 'marked accepted'],
        proposal_declined: [CircleX, 'marked declined'],
      }[log.action] as [typeof FileText, string]
      return {
        icon,
        text: (
          <>
            {who(log)} {verb} {d.proposalKind === 'proposal' ? 'proposal' : 'quote'} <Strong>{d.code}</Strong>
            {log.action !== 'proposal_created' && d.amount ? ` for ${formatMoney(d.amount)}` : ''}
          </>
        ),
      }
    }
    default:
      return { icon: History, text: <>{who(log)} changed this deal</> }
  }
}

const EMPTY_TITLE: Record<DealHistoryFilter, string> = {
  all: 'No history yet',
  payments: 'No payments yet',
  updates: 'No updates yet',
}

/**
 * The deal's History tab: newest first, 50 at a time, with Load more.
 * Filtered to payments or updates (remarks) on the server. With Void
 * payments, a recorded payment not yet voided offers Void under it.
 */
export function DealHistory({
  dealId,
  filter = 'all',
  canVoidPayments = false,
  currentRemarks,
}: {
  dealId: string
  filter?: DealHistoryFilter
  canVoidPayments?: boolean
  /** The deal's remarks now; `undefined` while it loads. */
  currentRemarks?: string | null
}) {
  const history = useInfiniteQuery(crmDealHistoryQuery(dealId, filter))
  // A remarks entry keeps only the text it replaced, so the text it saved is
  // the next-newer entry's "previous", or the deal's remarks for the newest.
  // Pages load newest first, so the newer entry is always at hand.
  const remarksText = new Map<string, string | null>()
  if (currentRemarks !== undefined) {
    let newer: string | null = currentRemarks
    for (const log of (history.data?.pages ?? []).flatMap((page) => page.items)) {
      if (log.action !== 'remarks_updated') continue
      remarksText.set(log.id, newer)
      newer = log.details.previous ?? null
    }
  }
  const voided = new Set(
    (history.data?.pages ?? [])
      .flatMap((page) => page.items)
      .filter((log) => log.action === 'payment_voided')
      .map((log) => log.details.paymentId),
  )
  const describeWithVoid = (log: CrmDealLog): DescribedEntry => {
    const entry = describe(log)
    if (log.action === 'remarks_updated') {
      return { ...entry, extra: <RemarksDetails text={remarksText.get(log.id)} previous={log.details.previous} /> }
    }
    const paymentId = log.details.paymentId
    if (!canVoidPayments || log.action !== 'payment_recorded' || !paymentId || voided.has(paymentId)) return entry
    return {
      ...entry,
      extra: (
        <>
          {entry.extra}
          <VoidPaymentAction paymentId={paymentId} />
        </>
      ),
    }
  }
  return (
    <HistoryTimeline
      history={history}
      label="Deal history"
      describe={describeWithVoid}
      automatic={isAutomaticDealLog}
      emptyTitle={EMPTY_TITLE[filter]}
    />
  )
}

/** A deal-history entry (deals and follow-ups) in the timeline. */
export const describeDealLog = describe
export const isAutomaticDealLog = (log: CrmDealLog) => !!log.details.automatic

/** One timeline entry: its icon, sentence and any quoted text under it. */
export interface DescribedEntry {
  icon: LucideIcon
  text: ReactNode
  extra?: ReactNode
  /** `danger`: a soft red card and icon, for what went wrong (a failed follow-up, an overdue payment). */
  tone?: 'danger'
  /** Shown in place of the entry's time (an overdue payment shows its due date). */
  stamp?: string
}

/**
 * The history timeline: icon thread, entry cards, Load more. Shared by deals,
 * follow-ups and tasks; `describe` turns an entry into its sentence, and
 * `automatic` greys the icon of what no one did by hand.
 */
export function HistoryTimeline<T extends { id: string; createdAt: string }>({
  history,
  label,
  describe,
  automatic,
  emptyTitle = 'No history yet',
}: {
  history: UseInfiniteQueryResult<InfiniteData<{ items: T[]; nextCursor: string | null }, unknown>, Error>
  label: string
  describe: (log: T) => DescribedEntry
  automatic?: (log: T) => boolean
  emptyTitle?: string
}) {
  const logs = history.data?.pages.flatMap((page) => page.items) ?? []

  if (history.isPending) {
    return (
      <div className="grid min-h-60 place-items-center">
        <Loader label="Loading history" />
      </div>
    )
  }
  if (history.isError && !logs.length) {
    return (
      <div className="rounded-xl bg-surface px-3.5 py-4 shadow-lift">
        <p className="text-body text-ink-2">Couldn’t load the history.</p>
        <Button size="sm" variant="secondary" className="mt-2" onClick={() => void history.refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  if (!logs.length) {
    return (
      <div className="grid min-h-60 place-items-center px-6 text-center">
        <div className="max-w-[30ch]">
          <History size={22} strokeWidth={1.8} aria-hidden className="mx-auto text-ink-3" />
          <p className="mt-2 text-body font-medium text-ink">{emptyTitle}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col" aria-label={label}>
        {logs.map((log, index) => {
          const { icon: Icon, text, extra, tone, stamp } = describe(log)
          const danger = tone === 'danger'
          const last = index === logs.length - 1
          return (
            <li key={log.id} className={`relative flex gap-3 ${last ? '' : 'pb-2'}`}>
              {/* The thread sits outside the cards: from this icon down to the next one. */}
              {!last && (
                <span aria-hidden className="absolute top-9 -bottom-3 left-3 w-px -translate-x-1/2 bg-line-strong" />
              )}
              <span
                className={`relative mt-3 grid size-6 shrink-0 place-items-center rounded-full ring-4 ring-canvas ${
                  danger
                    ? 'bg-danger-soft text-danger'
                    : automatic?.(log)
                      ? 'bg-surface-hover text-ink-3'
                      : 'bg-secondary-soft text-secondary-text'
                }`}
              >
                <Icon size={13} strokeWidth={2.2} aria-hidden />
              </span>
              <div
                className={`min-w-0 flex-1 rounded-xl px-3.5 py-3 shadow-lift ${
                  danger ? 'bg-danger-soft ring-1 ring-danger/20' : 'bg-surface'
                }`}
              >
                <p className={`text-body ${danger ? 'text-danger' : 'text-ink-2'}`}>{text}</p>
                <p className={`text-caption tabular-nums ${danger ? 'text-danger/80' : 'text-ink-3'}`}>
                  {stamp ?? formatStamp(log.createdAt)}
                </p>
                {extra}
              </div>
            </li>
          )
        })}
      </ol>
      {history.hasNextPage && (
        <Button
          variant="secondary"
          size="sm"
          className="self-center"
          onClick={() => void history.fetchNextPage()}
          loading={history.isFetchingNextPage}
        >
          {history.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </Button>
      )}
      {history.isFetchNextPageError && (
        <p className="text-center text-caption text-danger">Couldn’t load more. Try again.</p>
      )}
    </div>
  )
}
