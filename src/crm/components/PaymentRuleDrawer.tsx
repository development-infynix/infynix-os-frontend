import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Info, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AlertDialog } from '@/components/Alert'
import { Button } from '@/components/Button'
import { FormError, FormField } from '@/components/FormField'
import { Loader } from '@/components/Loader'
import { Select } from '@/components/Select'
import { ApiError } from '@/lib/api'
import {
  addDays,
  archivePaymentRule,
  formatDay,
  formatMoney,
  METHOD_LABEL,
  PAYMENT_AFFECTED_KEYS,
  pipelineRuleQuery,
  savePaymentRule,
  type PaymentRule,
  type PaymentRuleAnchor,
  type PaymentRuleMethod,
} from '@/lib/payments'
import { RadioDot } from './StagePicker'

interface PaymentRuleDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  pipelineId: string
  pipelineName: string
  /** "deal" or "opportunity", for the wording. */
  dealWord: string
}

type Kind = 'one-time' | 'recurring'

interface Draft {
  kind: Kind
  title: string
  amount: string
  method: PaymentRuleMethod
  cycleDays: string
  cycleCount: string
  anchor: PaymentRuleAnchor
  startDate: string
  remarks: string
}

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
        anchor: rule.anchor,
        startDate: rule.startDate,
        remarks: rule.remarks ?? '',
      }
    : {
        kind: 'recurring',
        title: '',
        amount: '',
        method: 'any',
        cycleDays: '30',
        cycleCount: '12',
        anchor: 'deal_joined',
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
 * (backend docs/payments-plan.md P1–P2). One-time or recurring; due dates the
 * same for every deal, or counted from when each deal joins. Same `app-drawer`
 * shell as the other Pipeline drawers.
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

  // Start from the saved rule each time it opens, once it has loaded (in render, so nothing stale shows).
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const key = open && rule.isSuccess ? `${pipelineId}:${rule.data?.id ?? 'none'}:${rule.dataUpdatedAt}` : null
  if (key !== loadedFor) {
    setLoadedFor(key)
    if (key) {
      setDraft(draftFrom(rule.data ?? null))
      setErrors({})
      setError(null)
    }
  }

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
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
        anchor: draft.anchor,
        startDate: draft.startDate,
        remarks: draft.remarks.trim() || undefined,
      })
      await refresh()
      onOpenChange(false)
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
          <div className="flex items-start gap-2 border-b border-line px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="truncate text-title font-semibold tracking-title">
                Payment actions
              </h2>
              <p className="mt-0.5 truncate text-label text-ink-3">{pipelineName}</p>
            </div>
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

          {rule.isPending ? (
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
            <form id={formId} onSubmit={submit} noValidate className="flex-1 overflow-y-auto bg-canvas px-4 py-4">
              <p className="mb-4 text-label text-ink-2">
                {existing
                  ? `Every ${dealWord} in this pipeline is paid by this rule.`
                  : `Set what each ${dealWord} in this pipeline pays. Without a rule, payments are recorded by hand.`}
              </p>
              <div className="flex flex-col gap-4">
                <div role="radiogroup" aria-label="Payment type" className="flex w-fit gap-1 rounded-xl bg-surface p-1.5 shadow-well">
                  {(['recurring', 'one-time'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      role="radio"
                      aria-checked={draft.kind === kind}
                      onClick={() => set('kind', kind)}
                      className={`flex h-8 min-w-[6.5rem] items-center justify-center rounded-lg px-3 text-label transition-colors ${
                        draft.kind === kind ? 'btn btn-primary' : 'font-medium text-ink-2 hover:bg-surface-hover hover:text-ink'
                      }`}
                    >
                      {kind === 'recurring' ? 'Recurring' : 'One-time'}
                    </button>
                  ))}
                </div>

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

                <div role="radiogroup" aria-label="Due dates" className="flex flex-col gap-2.5">
                  <span className="text-label font-medium text-ink-2">Due dates</span>
                  <AnchorOption
                    selected={draft.anchor === 'deal_joined'}
                    onSelect={() => set('anchor', 'deal_joined')}
                    title={`From when each ${dealWord} joins`}
                  >
                    The first payment is due the day a {dealWord} enters this pipeline (not before the start date).
                  </AnchorOption>
                  <AnchorOption
                    selected={draft.anchor === 'pipeline'}
                    onSelect={() => set('anchor', 'pipeline')}
                    title={`Same dates for every ${dealWord}`}
                  >
                    Everyone pays on the pipeline’s dates, from the start date, whenever they were added.
                  </AnchorOption>
                </div>

                <FormField
                  label={draft.anchor === 'pipeline' ? 'First payment due' : 'Start date'}
                  htmlFor={`${formId}-start`}
                  error={errors.startDate}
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

                {previewReady && (
                  <section aria-label="Summary" className="rounded-xl bg-surface p-3.5 shadow-lift">
                    <p className="text-body font-semibold text-ink tabular-nums">
                      {formatMoney(amount)}
                      {recurring ? ` × ${count} = ${formatMoney(amount * count)}` : ' once'}
                    </p>
                    <p className="mt-1 text-label text-ink-2">
                      {draft.anchor === 'pipeline' ? (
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
                      ) : recurring ? (
                        `Due when a ${dealWord} joins, then every ${days} day${days === 1 ? '' : 's'}, ${count} times.`
                      ) : (
                        `Due when a ${dealWord} joins.`
                      )}
                    </p>
                  </section>
                )}

                {existing && (
                  <p className="flex items-start gap-2 text-caption text-ink-3">
                    <Info size={14} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0" />
                    Once payments are recorded, changing the amount, method or dates starts a new rule. Recorded
                    payments keep what they were.
                  </p>
                )}
                <FormError message={error} />
              </div>
            </form>
          )}

          {rule.isSuccess && (
            <div className="flex items-center gap-2 border-t border-line bg-canvas/60 px-4 py-3">
              {existing && (
                <Button
                  variant="secondary"
                  className="mr-auto text-danger"
                  onClick={() => setConfirmingRemove(true)}
                  disabled={busy}
                >
                  Remove rule
                </Button>
              )}
              <Button variant="secondary" onClick={close} disabled={busy} className={existing ? '' : 'ml-auto'}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" form={formId} loading={busy}>
                {existing ? 'Save rule' : 'Add rule'}
              </Button>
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
        title="Remove the payment rule?"
        description={`${pipelineName} will have no payment rule: payments are then recorded by hand, and cards show no payment status. Payments already recorded stay in the ledger.`}
        confirmLabel="Remove rule"
        pendingLabel="Removing…"
        onConfirm={async () => {
          await archivePaymentRule(pipelineId)
          await refresh()
          onOpenChange(false)
        }}
      />
    </>
  )
}

function AnchorOption({
  selected,
  onSelect,
  title,
  children,
}: {
  selected: boolean
  onSelect: () => void
  title: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex w-full items-start gap-3 rounded-xl px-3.5 py-3 text-left transition-shadow duration-press ${
        selected ? 'bg-surface shadow-lift ring-2 ring-secondary' : 'bg-surface ring-1 ring-line hover:bg-surface-hover/50'
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-caption text-ink-3">{children}</span>
      </span>
      <span className="mt-0.5">
        <RadioDot checked={selected} />
      </span>
    </button>
  )
}
