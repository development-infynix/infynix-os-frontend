import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { Button } from '@/components/Button'
import { Detail, Muted, Panel } from '@/components/DetailPanel'
import { VoidPaymentAction } from '@/crm/components/DealPayments'
import { formatDay, formatMoney, METHOD_LABEL, paymentQuery, type Payment } from '@/lib/payments'
import { formatStamp } from '@/reports/lib/format'

/**
 * One payment in a right-side sheet, the Payments page's View (same shell as
 * the client and company drawers). With Void payments, a payment not yet
 * voided can be voided here with a reason.
 */
export function PaymentDetailsDrawer({
  payment,
  canVoid,
  onClose,
}: {
  /** The row's copy, refreshed on open; null closes the drawer. */
  payment: Payment | null
  canVoid: boolean
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const fresh = useQuery({ ...paymentQuery(payment?.id ?? ''), placeholderData: payment ?? undefined })
  const shown = fresh.data ?? payment
  const open = !!payment

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  const voided = Boolean(shown?.voidedAt)
  const cycle =
    shown && shown.cycleNo !== null && shown.cycleCount !== null && shown.cycleCount > 1
      ? `${shown.cycleNo} of ${shown.cycleCount}`
      : null

  return (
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
          <div className="flex items-start gap-2 border-b border-line px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="truncate text-title font-semibold tracking-title">
                {shown.subjectName}
              </h2>
              <p className={`text-label tabular-nums ${voided ? 'text-ink-3 line-through' : 'text-ink-2'}`}>
                {formatMoney(shown.amount)} · {formatDay(shown.paidOn)}
              </p>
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

          <div className="flex-1 overflow-y-auto bg-canvas px-4 py-4">
            {voided && (
              <p role="status" className="mb-4 rounded-lg bg-danger-soft px-3 py-2.5 text-label text-danger">
                Voided{shown.voidedByName ? ` by ${shown.voidedByName}` : ''}
                {shown.voidedAt ? ` on ${formatStamp(shown.voidedAt)}` : ''}: {shown.voidReason}
              </p>
            )}
            <Panel title="Payment">
              <Detail label="For">{shown.title}</Detail>
              {cycle && <Detail label="Cycle">{cycle}</Detail>}
              <Detail label="Amount">
                <span className={`tabular-nums ${voided ? 'line-through' : ''}`}>{formatMoney(shown.amount)}</span>
              </Detail>
              <Detail label="Paid on">
                <span className="tabular-nums">{formatDay(shown.paidOn)}</span>
              </Detail>
              <Detail label="Method">{METHOD_LABEL[shown.method]}</Detail>
              <Detail label="Reference">{shown.reference ?? <Muted>None</Muted>}</Detail>
              <Detail label="Rule">{shown.ruleId ? 'Pipeline rule' : <Muted>Recorded by hand</Muted>}</Detail>
            </Panel>
            <Panel title="From" className="mt-4">
              <Detail label={shown.companyId ? 'Company' : 'Client'}>{shown.subjectName}</Detail>
              <Detail label="Pipeline">{shown.pipelineName ?? <Muted>Deleted</Muted>}</Detail>
              <Detail label="Deal">{shown.dealId ? 'In the pipeline' : <Muted>Deleted; the payment stays</Muted>}</Detail>
            </Panel>
            <Panel title="Recorded" className="mt-4">
              <Detail label="By">{shown.recordedByName ?? <Muted>Unknown</Muted>}</Detail>
              <Detail label="On">
                <span className="tabular-nums">{formatStamp(shown.createdAt)}</span>
              </Detail>
              <Detail label="Remarks">{shown.remarks ?? <Muted>None</Muted>}</Detail>
            </Panel>
            {canVoid && !voided && (
              <div className="mt-4 rounded-xl bg-surface px-3.5 py-3 shadow-lift">
                <VoidPaymentAction paymentId={shown.id} />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end border-t border-line bg-canvas/60 px-4 py-3">
            <Button size="sm" variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </dialog>
  )
}
