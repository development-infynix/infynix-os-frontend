import { useInfiniteQuery } from '@tanstack/react-query'
import { Download, Flag, Loader2, PencilLine, Plus, RefreshCw, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ApiError } from '@/lib/api'
import {
  describeSchedule,
  downloadRulePayments,
  formatDay,
  formatMoney,
  METHOD_LABEL,
  paymentRuleHistoryQuery,
  ruleHistoryQuery,
  type PaymentRuleLog,
  type PaymentRuleTerms,
} from '@/lib/payments'
import { HistoryTimeline, type DescribedEntry } from './DealHistory'

const Strong = ({ children }: { children: ReactNode }) => <span className="font-medium text-ink">{children}</span>

const who = (log: PaymentRuleLog) => (log.actorName ? <Strong>{log.actorName}</Strong> : 'Someone')

const LABEL: Record<keyof PaymentRuleTerms, string> = {
  title: 'For',
  amount: 'Amount',
  method: 'Method',
  cycleCount: 'Payments',
  cycleDays: 'Every',
  startDate: 'Start date',
  remarks: 'Remarks',
}

/** One term as people read it. */
function show(field: keyof PaymentRuleTerms, value: unknown): ReactNode {
  if (value === null || value === undefined || value === '') return <em>empty</em>
  switch (field) {
    case 'amount':
      return formatMoney(String(value))
    case 'method':
      return METHOD_LABEL[value as PaymentRuleTerms['method']] ?? String(value)
    case 'cycleCount':
      return Number(value) === 1 ? 'One-time' : `${value} payments`
    case 'cycleDays':
      return `${value} day${Number(value) === 1 ? '' : 's'}`
    case 'startDate':
      return formatDay(String(value))
    default:
      return String(value)
  }
}

/** The changed terms, as "Amount: ₹5,000 → ₹6,000" rows. */
function Changes({ changes }: { changes: PaymentRuleLog['details']['changes'] }) {
  const rows = (Object.keys(LABEL) as (keyof PaymentRuleTerms)[]).flatMap((field) => {
    const change = changes?.[field]
    return change ? [{ field, ...change }] : []
  })
  if (!rows.length) return null
  return (
    <ul className="mt-1.5 flex flex-col gap-0.5 rounded-lg bg-canvas px-3 py-2 text-label text-ink-2">
      {rows.map((row) => (
        <li key={row.field} className="break-words tabular-nums">
          <span className="text-ink-3">{LABEL[row.field]}:</span> {show(row.field, row.from)} →{' '}
          <span className="text-ink">{show(row.field, row.to)}</span>
        </li>
      ))}
    </ul>
  )
}

/** The rule's terms in one line: ₹4,000 · Every 30 days × 6 · from 1 Jan. */
function Terms({ terms }: { terms: PaymentRuleTerms }) {
  return (
    <p className="mt-1.5 rounded-lg bg-canvas px-3 py-2 text-label text-ink-2 tabular-nums">
      {formatMoney(terms.amount)} · {describeSchedule(terms)} · {METHOD_LABEL[terms.method]} · from{' '}
      {formatDay(terms.startDate)}
    </p>
  )
}

/** Saves every payment under the rule as CSV: who recorded it, the deal, method, amount, voids. */
export function DownloadPayments({ ruleId, title }: { ruleId: string; title: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
      {/* A flat text action, like the drawer's + Schedule follow-up, not a raised button. */}
      <button
        type="button"
        disabled={busy}
        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-label font-semibold text-secondary-text transition-colors hover:bg-secondary-soft disabled:cursor-wait disabled:opacity-60"
        onClick={async () => {
          setBusy(true)
          setError(null)
          try {
            await downloadRulePayments(ruleId, title)
          } catch (caught) {
            setError(caught instanceof ApiError ? caught.message : 'The download failed. Try again.')
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? (
          <Loader2 size={14} strokeWidth={2} aria-hidden className="animate-spin" />
        ) : (
          <Download size={14} strokeWidth={2} aria-hidden />
        )}
        Download (CSV)
      </button>
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** `withDownload`: an ended entry offers its CSV (not in the rule drawer, whose footer has it). */
function describe(log: PaymentRuleLog, withDownload: boolean): DescribedEntry {
  const d = log.details
  const title = <Strong>“{d.title ?? d.terms?.title ?? 'the rule'}”</Strong>
  const entries: Record<PaymentRuleLog['action'], { icon: LucideIcon; text: ReactNode; extra?: ReactNode }> = {
    created: {
      icon: Plus,
      text: (
        <>
          {who(log)} set the payment rule {title}
        </>
      ),
      extra: d.terms ? <Terms terms={d.terms} /> : undefined,
    },
    edited: {
      icon: PencilLine,
      text: (
        <>
          {who(log)} edited {title}
        </>
      ),
      extra: <Changes changes={d.changes} />,
    },
    replaced: {
      icon: RefreshCw,
      text: (
        <>
          {who(log)} changed the terms of {title}. Payments were already recorded, so a new rule took over and the
          old one was archived
        </>
      ),
      extra: <Changes changes={d.changes} />,
    },
    // Stored as 'removed'; the rule is ended (archived), never deleted.
    removed: {
      icon: Flag,
      text: (
        <>
          {who(log)} ended the payment rule {title}
        </>
      ),
      extra: (
        <>
          {d.terms && <Terms terms={d.terms} />}
          {withDownload && log.ruleId && <DownloadPayments ruleId={log.ruleId} title={d.terms?.title ?? 'rule'} />}
        </>
      ),
    },
  }
  return entries[log.action]
}

/**
 * A payment rule's history, newest first with Load more (the deal history's
 * timeline): a pipeline's rules (Payment actions › History), or one rule's
 * own entries (Payments › Rules › a rule › History).
 */
export function PaymentRuleHistory(props: { pipelineId: string } | { ruleId: string }) {
  const history = useInfiniteQuery(
    'ruleId' in props ? ruleHistoryQuery(props.ruleId) : paymentRuleHistoryQuery(props.pipelineId),
  )
  return (
    <HistoryTimeline
      history={history}
      label="Payment rule history"
      describe={(log) => describe(log, !('ruleId' in props))}
      emptyTitle="No changes yet"
    />
  )
}
