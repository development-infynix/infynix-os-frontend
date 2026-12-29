import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { Detail, Panel } from '@/components/DetailPanel'
import { FormError, FormField } from '@/components/FormField'
import { Loader } from '@/components/Loader'
import { Pagination } from '@/components/Pagination'
import { Select } from '@/components/Select'
import { ApiError } from '@/lib/api'
import {
  CYCLE_PAGE_SIZE,
  dealPaymentsQuery,
  describeSchedule,
  formatDay,
  formatMoney,
  METHOD_LABEL,
  PAYMENT_AFFECTED_KEYS,
  PAYMENT_METHODS,
  recordPayment,
  STATUS_LABEL,
  voidPayment,
  type DealPayments as DealPaymentsData,
  type PaymentCycle,
  type PaymentMethod,
  type PaymentRule,
  type PaymentStatus,
} from '@/lib/payments'

const METHOD_OPTIONS = PAYMENT_METHODS.map((value) => ({ value, label: METHOD_LABEL[value] }))

const STATUS_CLASS: Record<PaymentStatus, string> = {
  paid: 'bg-secondary-soft text-secondary-text',
  pending: 'bg-surface-hover text-ink-2',
  due: 'bg-danger-soft text-danger',
}

/**
 * Record payment, opened from the deal drawer's More menu (backend
 * docs/payments-module.md §6). Under the pipeline's rule: the rule, each cycle
 * with its due date, and the first unpaid cycle's form open (any unpaid cycle
 * can be paid early). With no rule: a hand-typed payment. The payments
 * themselves are listed in History.
 */
export function DealPaymentRecorder({
  dealId,
  canRecord,
  onRecorded,
  onCancel,
  embedded = false,
}: {
  dealId: string
  canRecord: boolean
  /** After a payment is saved. */
  onRecorded: () => void
  /** Cancel on the hand-typed form. */
  onCancel: () => void
  /** Inside the deal drawer's next-steps card: no panels of its own, just rows. */
  embedded?: boolean
}) {
  // Undefined until a page is picked: the server opens on the page with the first unpaid cycle.
  const [cyclePage, setCyclePage] = useState<number | undefined>(undefined)
  const query = useQuery(dealPaymentsQuery(dealId, cyclePage))
  const paging = query.isFetching && query.isPlaceholderData

  if (query.isPending) {
    return (
      <div className="grid min-h-48 place-items-center">
        <Loader label="Loading payments" />
      </div>
    )
  }
  if (query.isError) {
    return (
      <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center">
        <p className="text-label text-ink-2">
          {query.error instanceof ApiError ? query.error.message : 'Payments couldn’t be loaded.'}
        </p>
        <Button size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    )
  }
  const data = query.data
  if (embedded) {
    return data.rule ? (
      <RuleSchedule
        data={data}
        rule={data.rule}
        dealId={dealId}
        canRecord={canRecord}
        onRecorded={onRecorded}
        onPage={setCyclePage}
        paging={paging}
        embedded
      />
    ) : (
      <>
        <p className="border-b border-line px-3.5 py-2.5 text-caption text-ink-3">
          This pipeline has no payment rule, so the payment is typed in.
        </p>
        <div className="px-3.5 py-3">
          <RecordForm dealId={dealId} rule={null} today={data.today} onDone={onRecorded} onCancel={onCancel} />
        </div>
      </>
    )
  }
  return data.rule ? (
    <RuleSchedule
      data={data}
      rule={data.rule}
      dealId={dealId}
      canRecord={canRecord}
      onRecorded={onRecorded}
      onPage={setCyclePage}
      paging={paging}
    />
  ) : (
    <Panel title="Record a payment" plain>
      <p className="border-b border-line px-3.5 py-2.5 text-caption text-ink-3">
        This pipeline has no payment rule, so the payment is typed in.
      </p>
      <div className="px-3.5 py-3">
        <RecordForm dealId={dealId} rule={null} today={data.today} onDone={onRecorded} onCancel={onCancel} />
      </div>
    </Panel>
  )
}

function useRefresh() {
  const queryClient = useQueryClient()
  return () => Promise.all(PAYMENT_AFFECTED_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
}

/** The pipeline's rule, locked, and its cycles for this deal. */
function RuleSchedule({
  data,
  rule,
  dealId,
  canRecord,
  onRecorded,
  onPage,
  paging,
  embedded = false,
}: {
  data: DealPaymentsData
  rule: PaymentRule
  dealId: string
  canRecord: boolean
  onRecorded: () => void
  onPage: (page: number) => void
  /** While another page of cycles loads. */
  paging: boolean
  embedded?: boolean
}) {
  // The first unpaid cycle opens ready to record; another can be picked instead (early is fine).
  const [recording, setRecording] = useState<number | null>(canRecord ? data.nextCycleNo : null)
  const paid = data.paidCount
  const cycles = (
    <>
    <ol aria-busy={paging} className={`divide-y divide-line transition-opacity ${paging ? 'opacity-50' : ''}`}>
      {data.cycles.map((cycle) => (
        <CycleRow
          key={cycle.cycleNo}
          cycle={cycle}
          rule={rule}
          today={data.today}
          next={cycle.cycleNo === data.nextCycleNo}
          canRecord={canRecord && recording !== cycle.cycleNo}
          recording={recording === cycle.cycleNo}
          onRecord={() => setRecording(cycle.cycleNo)}
          onCancel={() => setRecording(null)}
          onRecorded={onRecorded}
          dealId={dealId}
        />
      ))}
    </ol>
    {data.cyclePages > 1 && (
      <Pagination
        page={data.cyclePage}
        totalPages={data.cyclePages}
        total={rule.cycleCount}
        pageSize={CYCLE_PAGE_SIZE}
        onPageChange={onPage}
        busy={paging}
        noun="payments"
        className="border-t border-line bg-canvas/50 px-3.5 py-2"
      />
    )}
    </>
  )
  if (embedded) {
    // One summary line for the rule, then its cycles.
    return (
      <>
        <div className="border-b border-line px-3.5 py-2.5">
          <p className="flex flex-wrap items-center gap-x-2 text-label text-ink-2">
            <span className="font-medium text-ink">{rule.title}</span>
            <span className="tabular-nums">· {formatMoney(rule.amount)}</span>
            <span>· {describeSchedule(rule)}</span>
          </p>
          {/* No status chip here: each cycle below already says paid, due or overdue. */}
          <p className="mt-0.5 text-caption text-ink-3 tabular-nums">
            {paid} of {rule.cycleCount} paid · {formatMoney(data.totalReceived)} received
          </p>
        </div>
        {cycles}
      </>
    )
  }
  return (
    <>
      <Panel title="Payment rule">
        <Detail label="For">{rule.title}</Detail>
        <Detail label="Amount">
          <span className="tabular-nums">{formatMoney(rule.amount)}</span>
        </Detail>
        <Detail label="Schedule">{describeSchedule(rule)}</Detail>
        <Detail label="Method">{METHOD_LABEL[rule.method]}</Detail>
        <Detail label="Status">
          <span className="flex flex-wrap items-center gap-2">
            {data.status && (
              <span className={`rounded-md px-2 py-0.5 text-label font-semibold ${STATUS_CLASS[data.status]}`}>
                {STATUS_LABEL[data.status]}
              </span>
            )}
            <span className="text-label text-ink-2 tabular-nums">
              {paid} of {rule.cycleCount} paid
            </span>
          </span>
        </Detail>
        <Detail label="Received">
          <span className="tabular-nums">{formatMoney(data.totalReceived)}</span>
        </Detail>
      </Panel>

      <Panel title={rule.cycleCount === 1 ? 'Payment' : 'Schedule'} plain>
        {cycles}
      </Panel>
    </>
  )
}

function CycleRow({
  cycle,
  rule,
  today,
  next,
  canRecord,
  recording,
  onRecord,
  onCancel,
  onRecorded,
  dealId,
}: {
  cycle: PaymentCycle
  rule: PaymentRule
  today: string
  next: boolean
  canRecord: boolean
  recording: boolean
  onRecord: () => void
  onCancel: () => void
  onRecorded: () => void
  dealId: string
}) {
  const overdue = !cycle.paymentId && cycle.dueDate <= today
  const label = rule.cycleCount === 1 ? rule.title : `Payment ${cycle.cycleNo} of ${rule.cycleCount}`
  return (
    <li className={next && !recording ? 'bg-canvas/40' : ''}>
      <div className="flex items-center gap-3 px-3.5 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="block text-body text-ink">{label}</span>
          <span className={`block text-caption tabular-nums ${overdue ? 'font-medium text-danger' : 'text-ink-3'}`}>
            {overdue ? 'Overdue since ' : 'Due '}
            {formatDay(cycle.dueDate)}
          </span>
        </span>
        {cycle.paymentId ? (
          <span className="inline-flex items-center gap-1 text-label font-semibold text-secondary-text">
            <Check size={15} strokeWidth={2.5} aria-hidden />
            Paid
          </span>
        ) : (
          canRecord && (
            <Button size="sm" variant={next ? 'primary' : 'secondary'} onClick={onRecord}>
              Record
            </Button>
          )
        )}
      </div>
      {recording && (
        <div className="border-t border-line bg-canvas/50 px-3.5 py-3">
          <RecordForm
            key={cycle.cycleNo}
            dealId={dealId}
            rule={rule}
            cycleNo={cycle.cycleNo}
            today={today}
            onDone={onRecorded}
            onCancel={onCancel}
          />
        </div>
      )}
    </li>
  )
}

/**
 * Records one payment. Under a rule the title and amount are the rule's, and
 * the method too unless the rule takes any; otherwise everything is typed in.
 */
function RecordForm({
  dealId,
  rule,
  cycleNo,
  today,
  onDone,
  onCancel,
}: {
  dealId: string
  rule: PaymentRule | null
  cycleNo?: number
  today: string
  onDone: () => void
  onCancel: () => void
}) {
  const id = useId()
  const refresh = useRefresh()
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>(rule && rule.method !== 'any' ? rule.method : 'upi')
  const [reference, setReference] = useState('')
  const [paidOn, setPaidOn] = useState(today)
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pickMethod = !rule || rule.method === 'any'

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!rule) {
      if (!title.trim()) return setError('Enter what the payment is for.')
      if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || Number(amount) <= 0) {
        return setError('Enter an amount above 0, with at most 2 decimals.')
      }
    }
    if (!paidOn || paidOn > today) return setError('Pick a date up to today.')
    setBusy(true)
    setError(null)
    try {
      await recordPayment(dealId, {
        ...(rule ? { cycleNo } : { title: title.trim(), amount: Number(amount) }),
        ...(pickMethod ? { method } : {}),
        reference: reference.trim() || undefined,
        paidOn,
        remarks: remarks.trim() || undefined,
      })
      await refresh()
      onDone()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The payment couldn’t be recorded. Try again.')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {!rule && (
        <div className="grid grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-[1fr_9rem]">
          <FormField label="What it’s for" htmlFor={`${id}-title`}>
            <input
              id={`${id}-title`}
              value={title}
              maxLength={120}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Setup fee"
              className="field-input"
              autoFocus
            />
          </FormField>
          <FormField label="Amount (₹)" htmlFor={`${id}-amount`}>
            <input
              id={`${id}-amount`}
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ''))}
              className="field-input tabular-nums"
            />
          </FormField>
        </div>
      )}
      <div className="grid grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-2">
        {pickMethod && (
          <FormField label="Paid by" htmlFor={`${id}-method`}>
            <Select id={`${id}-method`} value={method} options={METHOD_OPTIONS} onChange={setMethod} />
          </FormField>
        )}
        <FormField label="Paid on" htmlFor={`${id}-date`}>
          <input
            id={`${id}-date`}
            type="date"
            value={paidOn}
            max={today}
            onChange={(event) => setPaidOn(event.target.value)}
            className="field-input tabular-nums"
          />
        </FormField>
        <FormField label="Reference (optional)" htmlFor={`${id}-reference`}>
          <input
            id={`${id}-reference`}
            value={reference}
            maxLength={100}
            onChange={(event) => setReference(event.target.value)}
            placeholder="Invoice or transaction no."
            className="field-input"
          />
        </FormField>
      </div>
      <FormField label="Remarks (optional)" htmlFor={`${id}-remarks`}>
        <textarea
          id={`${id}-remarks`}
          rows={2}
          maxLength={1000}
          value={remarks}
          onChange={(event) => setRemarks(event.target.value)}
          className="field-input h-auto min-h-16 resize-y py-2 leading-6"
        />
      </FormField>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" type="submit" loading={busy}>
          Record {rule ? formatMoney(rule.amount) : 'payment'}
        </Button>
      </div>
    </form>
  )
}

/**
 * Void, under a recorded payment in the deal's History: a reason, then the
 * payment stays in the ledger struck through (P7). Never deleted.
 */
export function VoidPaymentAction({ paymentId }: { paymentId: string }) {
  const refresh = useRefresh()
  const id = useId()
  const [voiding, setVoiding] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submitVoid(event: FormEvent) {
    event.preventDefault()
    if (!reason.trim()) return setError('Enter why it’s voided.')
    setBusy(true)
    setError(null)
    try {
      await voidPayment(paymentId, reason.trim())
      await refresh()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The payment couldn’t be voided. Try again.')
      setBusy(false)
    }
  }

  if (!voiding) {
    return (
      <button
        type="button"
        onClick={() => setVoiding(true)}
        className="mt-1 rounded text-caption font-medium text-ink-3 hover:text-danger"
      >
        Void payment
      </button>
    )
  }
  return (
    <form onSubmit={submitVoid} noValidate className="mt-2 flex flex-col gap-2 rounded-lg bg-canvas p-2.5">
      <label htmlFor={`${id}-reason`} className="text-label font-medium text-ink-2">
        Why void it? It stays in the ledger, struck through.
      </label>
      <input
        id={`${id}-reason`}
        value={reason}
        maxLength={500}
        onChange={(event) => {
          setReason(event.target.value)
          setError(null)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !busy) {
            event.preventDefault()
            event.stopPropagation()
            setVoiding(false)
          }
        }}
        placeholder="Recorded twice, wrong amount…"
        className="field-input"
        autoFocus
      />
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" onClick={() => setVoiding(false)} disabled={busy}>
          Cancel
        </Button>
        <Button size="sm" variant="danger" type="submit" loading={busy}>
          Void payment
        </Button>
      </div>
    </form>
  )
}
