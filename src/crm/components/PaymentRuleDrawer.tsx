import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AlertDialog } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Detail, Muted } from '@/components/DetailPanel'
import { FormError, FormField } from '@/components/FormField'
import { Loader } from '@/components/Loader'
import { Select } from '@/components/Select'
import { ApiError } from '@/lib/api'
import { TabButton } from './DealDetailsDrawer'
import { PaymentRuleHistory } from './PaymentRuleHistory'
import { EndRuleCard } from '@/payments/components/EndRuleCard'
import {
  addDays,
  archivePaymentRule,
  describeSchedule,
  formatDay,
  formatMoney,
  METHOD_LABEL,
  PAYMENT_AFFECTED_KEYS,
  pipelineRuleQuery,
  savePaymentRule,
  type PaymentRule,
  type PaymentRuleMethod,
} from '@/lib/payments'

interface PaymentRuleDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  pipelineId: string
  pipelineName: string
  /** "deal" or "opportunity", for the wording. */
  dealWord: string
}

type Kind = 'one-time' | 'recurring'
type RuleTab = 'rules' | 'history'

interface Draft {
  kind: Kind
  title: string
  amount: string
  method: PaymentRuleMethod
  cycleDays: string
  cycleCount: string
  startDate: string
  remarks: string
}

const KIND_OPTIONS: { value: Kind; label: string }[] = [
  { value: 'recurring', label: 'Recurring' },
  { value: 'one-time', label: 'One-time' },
]

const METHOD_OPTIONS = (Object.keys(METHOD_LABEL) as PaymentRuleMethod[]).map((value) => ({
  value,
  label: METHOD_LABEL[value],
}))

const todayLocal = () => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

const draftFrom = (rule: PaymentRule | null): Draft =>
  rule
    ? {
        kind: rule.cycleCount === 1 ? 'one-time' : 'recurring',
        title: rule.title,
        amount: String(Number(rule.amount)),
        method: rule.method,
        cycleDays: String(rule.cycleDays),
        cycleCount: String(rule.cycleCount === 1 ? 12 : rule.cycleCount),
        startDate: rule.startDate,
        remarks: rule.remarks ?? '',
      }
    : {
        kind: 'one-time',
        title: '',
        amount: '',
        method: 'any',
        cycleDays: '30',
        cycleCount: '12',
        startDate: todayLocal(),
        remarks: '',
      }

type Errors = Partial<Record<'title' | 'amount' | 'cycleDays' | 'cycleCount' | 'startDate', string>>

function validate(draft: Draft): Errors {
  const errors: Errors = {}
  if (!draft.title.trim()) errors.title = 'Enter what the payment is for.'
  const amount = Number(draft.amount)
  if (!draft.amount.trim() || !Number.isFinite(amount) || amount <= 0) errors.amount = 'Enter an amount above 0.'
  else if (!/^\d+(\.\d{1,2})?$/.test(draft.amount.trim())) errors.amount = 'Use at most 2 decimals.'
  if (draft.kind === 'recurring') {
    const days = Number(draft.cycleDays)
    if (!Number.isInteger(days) || days < 1 || days > 365) errors.cycleDays = '1 to 365 days.'
    const count = Number(draft.cycleCount)
    if (!Number.isInteger(count) || count < 2 || count > 60) errors.cycleCount = '2 to 60 payments.'
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.startDate)) errors.startDate = 'Pick the start date.'
  return errors
}

/**
 * Pipeline › Actions › Payment actions: the pipeline's one payment rule
 * (backend docs/payments-module.md P1–P2). The type sets the due dates: recurring
 * is one cycle from the start date, the same for every deal (those already in
 * the pipeline too); one-time is due on the start date, or the day a deal
 * joins if that's later. Same `app-drawer` shell as the other Pipeline drawers.
 */
export function PaymentRuleDrawer({ open, onOpenChange, pipelineId, pipelineName, dealWord }: PaymentRuleDrawerProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const formId = useId()
  const queryClient = useQueryClient()
  const rule = useQuery({ ...pipelineRuleQuery(pipelineId), enabled: open && Boolean(pipelineId) })
  const [draft, setDraft] = useState<Draft>(() => draftFrom(null))
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmingRemove, setConfirmingRemove] = useState(false)
  const [tab, setTab] = useState<RuleTab>('rules')
  /** A saved rule shows read-only; the pen unlocks what it's for and the remarks only. */
  const [editing, setEditing] = useState(false)
  const tabsId = useId()

  // Start from the saved rule each time it opens, once it has loaded (in render, so nothing stale shows).
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const key = open && rule.isSuccess ? `${pipelineId}:${rule.data?.id ?? 'none'}:${rule.dataUpdatedAt}` : null
  if (key !== loadedFor) {
    setLoadedFor(key)
    if (key) {
      setDraft(draftFrom(rule.data ?? null))
      setErrors({})
      setError(null)
      setEditing(false)
    }
  }

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      setTab('rules')
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  function close() {
    if (busy) return
    onOpenChange(false)
  }

  const set = <K extends keyof Draft>(field: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setError(null)
  }

  function cancelEdit() {
    setDraft(draftFrom(rule.data ?? null))
    setErrors({})
    setError(null)
    setEditing(false)
  }

  async function refresh() {
    await Promise.all(PAYMENT_AFFECTED_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found = validate(draft)
    setErrors(found)
    if (Object.values(found).some(Boolean)) return
    setBusy(true)
    setError(null)
    try {
      const recurring = draft.kind === 'recurring'
      await savePaymentRule(pipelineId, {
        title: draft.title.trim(),
        amount: Number(draft.amount),
        method: draft.method,
        cycleCount: recurring ? Number(draft.cycleCount) : 1,
        cycleDays: recurring ? Number(draft.cycleDays) : 30,
        startDate: draft.startDate,
        remarks: draft.remarks.trim() || undefined,
      })
      await refresh()
      // A new rule closes the drawer; an edit goes back to the read-only view.
      if (existing) setEditing(false)
      else onOpenChange(false)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The rule couldn’t be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const recurring = draft.kind === 'recurring'
  const count = recurring ? Number(draft.cycleCount) : 1
  const days = Number(draft.cycleDays)
  const amount = Number(draft.amount)
  const previewReady =
    amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(draft.startDate) && (!recurring || (days >= 1 && count >= 2))
  const existing = rule.data ?? null
  const summary = previewReady && (
    <section aria-label="Summary" className="rounded-xl bg-surface p-3.5 shadow-lift">
      <p className="text-body font-semibold text-ink tabular-nums">
        {formatMoney(amount)}
        {recurring ? ` × ${count} = ${formatMoney(amount * count)}` : ' once'}
      </p>
      <p className="mt-1 text-label text-ink-2">
        {recurring ? (
          <>
            Due {formatDay(draft.startDate)}
            {recurring && (
              <>
                , {formatDay(addDays(draft.startDate, days))}
                {count > 2 && <>, {formatDay(addDays(draft.startDate, days * 2))}</>}
                {count > 3 && ' …'} until {formatDay(addDays(draft.startDate, days * (count - 1)))}
              </>
            )}
            .
          </>
        ) : (
          `Due ${formatDay(draft.startDate)} for ${dealWord}s already here. New ${dealWord}s are due the day they join.`
        )}
      </p>
    </section>
  )

  return (
    <>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onCancel={(event) => {
          if (event.target !== event.currentTarget) return
          event.preventDefault()
          close()
        }}
        onClose={(event) => {
          if (event.target !== event.currentTarget) return
          if (busy) ref.current?.showModal()
          else if (open) onOpenChange(false)
        }}
        onKeyDown={(event) => event.key === 'Escape' && event.stopPropagation()}
        onClick={(event) => event.target === event.currentTarget && close()}
        tabIndex={-1}
        className="app-drawer w-full max-w-sheet border-0 bg-surface p-0 text-ink shadow-dialog outline-none"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            {/* The tabs are the header; the title stays for screen readers. */}
            <h2 id={titleId} className="sr-only">
              Payment actions for {pipelineName}
            </h2>
            <div
              role="tablist"
              aria-label="Payment actions sections"
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                event.preventDefault()
                const next: RuleTab = event.key === 'Home' ? 'rules' : event.key === 'End' ? 'history' : tab === 'rules' ? 'history' : 'rules'
                setTab(next)
                document.getElementById(`${tabsId}-${next}-tab`)?.focus()
              }}
              className="flex w-fit gap-1 rounded-xl bg-canvas p-1.5 shadow-well"
            >
              <TabButton id={`${tabsId}-rules-tab`} controls={formId} selected={tab === 'rules'} onSelect={() => setTab('rules')}>
                Rules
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
            <span className="flex-1" />
            <button
              type="button"
              onClick={close}
              disabled={busy}
              aria-label="Close"
              className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink disabled:opacity-50"
            >
              <X size={18} strokeWidth={1.9} aria-hidden />
            </button>
          </div>

          {tab === 'history' ? (
            <div
              id={`${tabsId}-panel`}
              role="tabpanel"
              aria-labelledby={`${tabsId}-history-tab`}
              className="flex-1 overflow-y-auto bg-canvas px-4 py-4"
            >
              <PaymentRuleHistory pipelineId={pipelineId} />
            </div>
          ) : rule.isPending ? (
            <div className="grid flex-1 place-items-center bg-canvas">
              <Loader label="Loading the payment rule" />
            </div>
          ) : rule.isError ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-canvas px-6 text-center">
              <p className="text-label text-ink-2">The payment rule couldn’t be loaded.</p>
              <Button size="sm" onClick={() => void rule.refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <form
              id={formId}
              onSubmit={submit}
              noValidate
              role="tabpanel"
              aria-labelledby={`${tabsId}-rules-tab`}
              className="flex-1 overflow-y-auto bg-canvas px-4 py-4"
            >
              <p className="mb-4 text-label text-ink-2">
                {existing ? (
                  <>
                    Every {dealWord} in <span className="font-medium text-ink">{pipelineName}</span> is paid by this rule.
                  </>
                ) : (
                  <>
                    Set what each {dealWord} in <span className="font-medium text-ink">{pipelineName}</span> pays. Without
                    a rule, payments are recorded by hand.
                  </>
                )}
              </p>
              {existing ? (
                <RuleView
                  rule={existing}
                  draft={draft}
                  errors={errors}
                  editing={editing}
                  onEdit={() => setEditing(true)}
                  set={set}
                  formId={formId}
                  summary={summary}
                  error={error}
                  busy={busy}
                  onRemove={() => setConfirmingRemove(true)}
                />
              ) : (
              <div className="flex flex-col gap-4">
                {/* What it's for, with the type beside it (a select, like Method). */}
                <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
                  <FormField label="What it’s for" htmlFor={`${formId}-title`} error={errors.title}>
                    <input
                      id={`${formId}-title`}
                      value={draft.title}
                      maxLength={120}
                      onChange={(event) => set('title', event.target.value)}
                      placeholder={recurring ? 'Monthly retainer' : 'Setup fee'}
                      aria-invalid={Boolean(errors.title)}
                      className="field-input"
                    />
                  </FormField>
                  <FormField label="Type" htmlFor={`${formId}-kind`}>
                    <Select
                      id={`${formId}-kind`}
                      value={draft.kind}
                      options={KIND_OPTIONS}
                      onChange={(value) => set('kind', value)}
                    />
                  </FormField>
                </div>

                <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
                  <FormField label="Amount (₹)" htmlFor={`${formId}-amount`} error={errors.amount}>
                    <input
                      id={`${formId}-amount`}
                      inputMode="decimal"
                      value={draft.amount}
                      onChange={(event) => set('amount', event.target.value.replace(/[^\d.]/g, ''))}
                      placeholder="5000"
                      aria-invalid={Boolean(errors.amount)}
                      className="field-input tabular-nums"
                    />
                  </FormField>
                  <FormField label="Method" htmlFor={`${formId}-method`}>
                    <Select
                      id={`${formId}-method`}
                      value={draft.method}
                      options={METHOD_OPTIONS}
                      onChange={(value) => set('method', value)}
                    />
                  </FormField>
                </div>

                {recurring && (
                  <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                    <FormField label="Every (days)" htmlFor={`${formId}-days`} error={errors.cycleDays}>
                      <input
                        id={`${formId}-days`}
                        inputMode="numeric"
                        value={draft.cycleDays}
                        onChange={(event) => set('cycleDays', event.target.value.replace(/\D/g, ''))}
                        aria-invalid={Boolean(errors.cycleDays)}
                        className="field-input tabular-nums"
                      />
                    </FormField>
                    <FormField label="Payments" htmlFor={`${formId}-count`} error={errors.cycleCount}>
                      <input
                        id={`${formId}-count`}
                        inputMode="numeric"
                        value={draft.cycleCount}
                        onChange={(event) => set('cycleCount', event.target.value.replace(/\D/g, ''))}
                        aria-invalid={Boolean(errors.cycleCount)}
                        className="field-input tabular-nums"
                      />
                    </FormField>
                  </div>
                )}

                <FormField
                  label={recurring ? 'Cycle starts' : 'Due from'}
                  htmlFor={`${formId}-start`}
                  error={errors.startDate}
                  hint={
                    recurring
                      ? `Every ${dealWord}, including those already in the pipeline, pays on the same dates from here.`
                      : `${dealWord[0].toUpperCase()}${dealWord.slice(1)}s already in the pipeline are due on this date. Those that join later are due the day they join.`
                  }
                >
                  <input
                    id={`${formId}-start`}
                    type="date"
                    value={draft.startDate}
                    onChange={(event) => set('startDate', event.target.value)}
                    aria-invalid={Boolean(errors.startDate)}
                    className="field-input tabular-nums"
                  />
                </FormField>

                <FormField label="Remarks (optional)" htmlFor={`${formId}-remarks`}>
                  <textarea
                    id={`${formId}-remarks`}
                    rows={3}
                    maxLength={1000}
                    value={draft.remarks}
                    onChange={(event) => set('remarks', event.target.value)}
                    className="field-input h-auto min-h-20 resize-y py-2 leading-6"
                  />
                </FormField>

                {summary}

                <FormError message={error} />
              </div>
              )}
            </form>
          )}

          {tab === 'rules' && rule.isSuccess && (
            <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas/60 px-4 py-3">
              {existing && !editing ? (
                <Button variant="secondary" onClick={close}>
                  Close
                </Button>
              ) : (
                <>
                  <Button variant="secondary" onClick={existing ? cancelEdit : close} disabled={busy}>
                    Cancel
                  </Button>
                  <Button variant="primary" type="submit" form={formId} loading={busy}>
                    {existing ? 'Save' : 'Add rule'}
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </dialog>
      <AlertDialog
        open={confirmingRemove}
        onOpenChange={setConfirmingRemove}
        tone="danger"
        icon={null}
        width="compact"
        title="End the payment rule?"
        description={`${pipelineName} will have no payment rule until you add one. Payments already recorded stay in the ledger, and History keeps a download of them.`}
        confirmLabel="End rule"
        pendingLabel="Ending…"
        onConfirm={async () => {
          await archivePaymentRule(pipelineId)
          await refresh()
          onOpenChange(false)
        }}
      />
    </>
  )
}

/**
 * A saved rule, read-only: its terms can't change (remove it and add a new one
 * for that). The pen unlocks what it's for and the remarks. Removing sits in a
 * danger-zone card at the end, not in the footer.
 */
function RuleView({
  rule,
  draft,
  errors,
  editing,
  onEdit,
  set,
  formId,
  summary,
  error,
  busy,
  onRemove,
}: {
  rule: PaymentRule
  draft: Draft
  errors: Errors
  editing: boolean
  onEdit: () => void
  set: <K extends keyof Draft>(field: K, value: Draft[K]) => void
  formId: string
  summary: ReactNode
  error: string | null
  busy: boolean
  onRemove: () => void
}) {
  const recurring = rule.cycleCount > 1
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby={`${formId}-rule`} className="overflow-hidden rounded-xl bg-surface shadow-lift">
        <div className="flex items-center border-b border-line bg-canvas/50 py-1 pr-1.5 pl-3.5">
          <h3 id={`${formId}-rule`} className="flex-1 py-1 text-caption font-semibold text-ink-2">
            Payment rule
          </h3>
          {!editing && (
            <button
              type="button"
              onClick={onEdit}
              aria-label="Edit what it’s for and remarks"
              title="Edit what it’s for and remarks"
              className="grid size-7 cursor-pointer place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
            >
              <Pencil size={14} strokeWidth={2} aria-hidden />
            </button>
          )}
        </div>
        <dl className="divide-y divide-line">
          <Detail label="For">
            {editing ? (
              <>
                <input
                  id={`${formId}-title`}
                  aria-label="What it’s for"
                  value={draft.title}
                  maxLength={120}
                  autoFocus
                  onChange={(event) => set('title', event.target.value)}
                  aria-invalid={Boolean(errors.title)}
                  className="field-input"
                />
                {errors.title && <p className="mt-1 text-caption text-danger">{errors.title}</p>}
              </>
            ) : (
              rule.title
            )}
          </Detail>
          <Detail label="Type">{recurring ? 'Recurring' : 'One-time'}</Detail>
          <Detail label="Amount">
            <span className="tabular-nums">{formatMoney(rule.amount)}</span>
          </Detail>
          <Detail label="Method">{METHOD_LABEL[rule.method]}</Detail>
          {recurring && <Detail label="Schedule">{describeSchedule(rule)}</Detail>}
          <Detail label={recurring ? 'Cycle starts' : 'Due from'}>
            <span className="tabular-nums">{formatDay(rule.startDate)}</span>
          </Detail>
          <Detail label="Remarks">
            {editing ? (
              <textarea
                id={`${formId}-remarks`}
                aria-label="Remarks"
                rows={3}
                maxLength={1000}
                value={draft.remarks}
                onChange={(event) => set('remarks', event.target.value)}
                className="field-input h-auto min-h-20 resize-y py-2 leading-6"
              />
            ) : rule.remarks ? (
              <span className="whitespace-pre-wrap">{rule.remarks}</span>
            ) : (
              <Muted>None</Muted>
            )}
          </Detail>
        </dl>
      </section>

      {summary}
      <FormError message={error} />

      {!editing && <EndRuleCard onEnd={onRemove} disabled={busy} />}
    </div>
  )
}
