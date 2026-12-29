import { useQueryClient } from '@tanstack/react-query'
import { Flag, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AlertDialog } from '@/components/Alert'
import { Detail, Muted, Panel } from '@/components/DetailPanel'
import { TabButton } from '@/crm/components/DealDetailsDrawer'
import { DownloadPayments, PaymentRuleHistory } from '@/crm/components/PaymentRuleHistory'
import { hasAccess } from '@/lib/access'
import { useSession } from '@/lib/auth'
import {
  archivePaymentRule,
  describeSchedule,
  formatDay,
  formatMoney,
  METHOD_LABEL,
  PAYMENT_AFFECTED_KEYS,
  type PaymentRuleSummary,
} from '@/lib/payments'
import { formatStamp } from '@/reports/lib/format'
import { EndRuleCard } from './EndRuleCard'

type Tab = 'overview' | 'history'

/**
 * One payment rule, opened from its card on Payments › Rules: Overview (the
 * rule's terms and what it has brought in; End rule while it's in use, when it
 * was ended once it isn't) and History (this rule's entries only: set, edited,
 * ended). Same `app-drawer` shell as the other drawers.
 */
export function RuleDetailsDrawer({ rule, onClose }: { rule: PaymentRuleSummary | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const tabsId = useId()
  const queryClient = useQueryClient()
  const session = useSession()
  // Ending and the export are rule management (Pipeline › Actions › Payment actions).
  const canManage =
    hasAccess(session, 'crm') && hasAccess(session, 'crm.actions') && hasAccess(session, 'crm.payment_rules')
  const [tab, setTab] = useState<Tab>('overview')
  const [ending, setEnding] = useState(false)
  // Keep the last rule while the drawer closes, so it doesn't empty mid-animation.
  const [shown, setShown] = useState(rule)
  if (rule && rule !== shown) setShown(rule)
  const open = Boolean(rule)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      setTab('overview')
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  function onTabKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next: Tab =
      event.key === 'Home' ? 'overview' : event.key === 'End' ? 'history' : tab === 'overview' ? 'history' : 'overview'
    setTab(next)
    document.getElementById(`${tabsId}-${next}-tab`)?.focus()
  }

  const recurring = (shown?.cycleCount ?? 1) > 1
  const ended = shown?.status === 'archived'

  return (
    <>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onCancel={(event) => {
          if (event.target !== event.currentTarget) return
          event.preventDefault()
          onClose()
        }}
        onKeyDown={(event) => event.key === 'Escape' && event.stopPropagation()}
        onClick={(event) => event.target === event.currentTarget && onClose()}
        tabIndex={-1}
        className="app-drawer w-full max-w-sheet border-0 bg-surface p-0 text-ink shadow-dialog outline-none"
      >
        {shown && (
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              {/* The tabs are the header; the rule's name stays for screen readers. */}
              <h2 id={titleId} className="sr-only">
                Payment rule {shown.title}
              </h2>
              <div
                role="tablist"
                aria-label="Payment rule sections"
                onKeyDown={onTabKeyDown}
                className="flex w-fit gap-1 rounded-xl bg-canvas p-1.5 shadow-well"
              >
                <TabButton
                  id={`${tabsId}-overview-tab`}
                  controls={`${tabsId}-panel`}
                  selected={tab === 'overview'}
                  onSelect={() => setTab('overview')}
                >
                  Overview
                </TabButton>
                <TabButton
                  id={`${tabsId}-history-tab`}
                  controls={`${tabsId}-panel`}
                  selected={tab === 'history'}
                  onSelect={() => setTab('history')}
                >
                  History
                </TabButton>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="ml-auto grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
              >
                <X size={18} strokeWidth={1.9} aria-hidden />
              </button>
            </div>

            <div
              id={`${tabsId}-panel`}
              role="tabpanel"
              aria-labelledby={`${tabsId}-${tab}-tab`}
              className="flex-1 overflow-y-auto bg-canvas px-4 py-4"
            >
              {tab === 'history' ? (
                <PaymentRuleHistory ruleId={shown.id} />
              ) : (
                <div className="flex flex-col gap-4">
                  {ended && shown.archivedAt && (
                    <p
                      role="status"
                      className="flex items-start gap-2 rounded-lg bg-surface-hover px-3 py-2.5 text-label text-ink-2"
                    >
                      <Flag size={15} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-ink-3" />
                      <span>
                        This rule was ended on{' '}
                        <span className="font-medium text-ink tabular-nums">{formatStamp(shown.archivedAt)}</span>
                        {shown.archivedByName && (
                          <>
                            {' '}
                            by <span className="font-medium text-ink">{shown.archivedByName}</span>
                          </>
                        )}
                        .
                      </span>
                    </p>
                  )}

                  <Panel title="Rule">
                    <Detail label="For">{shown.title}</Detail>
                    <Detail label="Pipeline">{shown.pipelineName}</Detail>
                    <Detail label="Type">{recurring ? 'Recurring' : 'One-time'}</Detail>
                    <Detail label="Amount">
                      <span className="tabular-nums">{formatMoney(shown.amount)}</span>
                    </Detail>
                    <Detail label="Method">{METHOD_LABEL[shown.method]}</Detail>
                    {recurring && <Detail label="Schedule">{describeSchedule(shown)}</Detail>}
                    <Detail label={recurring ? 'Cycle starts' : 'Due from'}>
                      <span className="tabular-nums">
                        {formatDay(shown.startDate)}
                        {!recurring && <span className="text-ink-3"> or on joining</span>}
                      </span>
                    </Detail>
                    <Detail label="Remarks">
                      {shown.remarks ? (
                        <span className="whitespace-pre-wrap">{shown.remarks}</span>
                      ) : (
                        <Muted>None</Muted>
                      )}
                    </Detail>
                  </Panel>

                  <section className="rounded-xl bg-surface shadow-lift">
                    <h3 className="rounded-t-xl border-b border-line bg-canvas/50 px-3.5 py-2 text-caption font-semibold text-ink-2">
                      Records
                    </h3>
                    <dl className="divide-y divide-line">
                      <Detail label="Payments">
                        <span className="tabular-nums">{shown.paymentCount}</span>
                      </Detail>
                      <Detail label="Received">
                        <span className="font-semibold tabular-nums">{formatMoney(shown.totalReceived)}</span>
                      </Detail>
                      <Detail label="Set by">{shown.createdByName ?? <Muted>Unknown</Muted>}</Detail>
                      <Detail label="Set on">
                        <span className="tabular-nums">{formatStamp(shown.createdAt)}</span>
                      </Detail>
                    </dl>
                  </section>

                  {!ended && canManage && <EndRuleCard onEnd={() => setEnding(true)} />}
                </div>
              )}
            </div>

            {/* The export stays in reach on both tabs. */}
            {canManage && (
              <div className="border-t border-line bg-canvas/60 px-4 pt-1 pb-3">
                <DownloadPayments ruleId={shown.id} title={shown.title} />
              </div>
            )}
          </div>
        )}
      </dialog>
      {shown && (
        <AlertDialog
          open={ending}
          onOpenChange={setEnding}
          tone="danger"
          icon={null}
          width="compact"
          title="End the payment rule?"
          description={`${shown.pipelineName} will have no payment rule until you add one. Payments already recorded stay in the ledger, and History keeps a download of them.`}
          confirmLabel="End rule"
          pendingLabel="Ending…"
          onConfirm={async () => {
            await archivePaymentRule(shown.pipelineId)
            await Promise.all(PAYMENT_AFFECTED_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
            onClose()
          }}
        />
      )}
    </>
  )
}
