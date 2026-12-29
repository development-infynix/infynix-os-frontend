import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormField'
import { ExpandPicker } from '@/components/ExpandPicker'
import { ApiError } from '@/lib/api'
import { CRM_KEY } from '@/lib/crm'
import {
  STATUS_LABEL,
  stepFollowup,
  type AllowedFollowupAction,
  type CalendarEvent,
  type FollowupAction,
  type FollowupField,
  type FollowupStatus,
} from '../api'
import { ZonedDateTime } from './TaskSteps'

/*
 * A follow-up's Status dropdown (docs/pipeline-module.md Part 6 §2), like the task's:
 * only the steps the server lists for this viewer, each with its one input.
 */

type Tone = 'primary' | 'neutral' | 'danger'

const STEPS: Record<FollowupAction, { label: string; heading: string; tone: Tone }> = {
  complete: { label: 'Complete', heading: 'Mark complete', tone: 'primary' },
  no_answer: { label: 'No answer', heading: 'No one answered: it goes for approval', tone: 'neutral' },
  cancel_no_answer: { label: 'Cancel follow-up', heading: 'Cancel instead of approving the No answer', tone: 'danger' },
  approve: { label: 'Approve', heading: 'Approve: it goes to the deal’s History', tone: 'primary' },
  reschedule: { label: 'Reschedule', heading: 'Reschedule', tone: 'primary' },
  reopen: { label: 'Reopen', heading: 'Reopen', tone: 'neutral' },
  failed_reason: { label: 'Save reason', heading: 'Say why it failed', tone: 'neutral' },
  request_cancel: { label: 'Ask to cancel', heading: 'Ask to cancel', tone: 'neutral' },
  approve_cancel: { label: 'Allow cancel', heading: 'Allow the cancel', tone: 'danger' },
  decline_cancel: { label: 'Decline', heading: 'Decline the cancel request', tone: 'neutral' },
  withdraw_cancel: { label: 'Withdraw', heading: 'Withdraw the request', tone: 'neutral' },
  fail: { label: 'Mark failed', heading: 'Mark failed', tone: 'danger' },
  cancel: { label: 'Cancel follow-up', heading: 'Cancel the follow-up', tone: 'danger' },
}

const FIELDS: Record<FollowupField, { label: string; kind: 'text' | 'datetime' }> = {
  completionRemarks: { label: 'How did it go?', kind: 'text' },
  failedReason: { label: 'Why did it fail?', kind: 'text' },
  cancelReason: { label: 'Why cancel it?', kind: 'text' },
  dueAt: { label: 'New follow-up time', kind: 'datetime' },
  reopenReason: { label: 'Why reopen it?', kind: 'text' },
}

/** "25 Dec" in the company timezone. */
const formatDayIn = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone }).format(new Date(iso))

const order = (a: AllowedFollowupAction) => {
  const tone = STEPS[a.action].tone
  return tone === 'danger' ? 2 : tone === 'primary' ? 0 : 1
}

interface FollowupStepsProps {
  event: CalendarEvent
  timezone: string
  now: number
  viewerId: string
  onChanged: () => Promise<unknown>
}

export function FollowupSteps({ event, timezone, now, viewerId, onChanged }: FollowupStepsProps) {
  const actions = (event.permissions.actions as AllowedFollowupAction[]).slice().sort((a, b) => order(a) - order(b))
  const [active, setActive] = useState<AllowedFollowupAction | null>(null)
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const current = event.effectiveStatus as FollowupStatus

  async function run(action: FollowupAction, input: Partial<Record<FollowupField, string>>) {
    setBusy(true)
    setError(null)
    try {
      await stepFollowup(event.id, event.version, action, input)
      setActive(null)
      // The deal's card, History and drawer show the follow-up too.
      void queryClient.invalidateQueries({ queryKey: CRM_KEY })
      await onChanged()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) await onChanged()
      setError(cause instanceof ApiError && cause.status !== 500 ? cause.message : 'Couldn’t save. Try again.')
    } finally {
      setBusy(false)
    }
  }

  /** The Status list opens in place (pushing the form down), like the other pickers here. */
  const statusOptions = [
    { value: '', label: STATUS_LABEL[current], meta: 'now' },
    ...actions.map((step) => ({
      value: step.action,
      label:
        step.to === current ? STEPS[step.action].heading : `${STEPS[step.action].heading} → ${STATUS_LABEL[step.to]}`,
      danger: STEPS[step.action].tone === 'danger',
    })),
  ]

  if (!actions.length) return null

  return (
    <section aria-label="Status" className="rounded-xl bg-surface p-3.5 shadow-lift">
      <p className="block text-label font-semibold text-ink-2">Status</p>
      <div className="mt-1.5">
        <ExpandPicker
          label="Status"
          open={statusOpen}
          onToggle={() => setStatusOpen((o) => !o)}
          disabled={busy}
          loading={false}
          placeholder={STATUS_LABEL[current]}
          value={statusOptions.find((o) => o.value === (active?.action ?? ''))?.label ?? STATUS_LABEL[current]}
          selected={active?.action ?? ''}
          emptyText="Nothing to change."
          options={statusOptions}
          onPick={(value) => {
            setError(null)
            setActive(actions.find((a) => a.action === value) ?? null)
            setStatusOpen(false)
          }}
        />
      </div>
      {!active && <FormError message={error} />}
      {/* The assignee completes or fails it on its day; before then, say when. */}
      {!active &&
        current === 'follow_up' &&
        event.assigneeId === viewerId &&
        event.dueDayStart &&
        now < Date.parse(event.dueDayStart) &&
        !actions.some((a) => a.action === 'complete') && (
          <p className="mt-2 text-caption text-ink-3">
            You can mark it completed or failed from {formatDayIn(event.endsAt, timezone)}.
          </p>
        )}
      {active && (
        <StepForm
          key={active.action}
          step={active}
          timezone={timezone}
          now={now}
          busy={busy}
          error={error}
          onBack={() => {
            setActive(null)
            setError(null)
          }}
          onSubmit={(input) => void run(active.action, input)}
        />
      )}
    </section>
  )
}

function StepForm({
  step,
  timezone,
  now,
  busy,
  error,
  onBack,
  onSubmit,
}: {
  step: AllowedFollowupAction
  timezone: string
  now: number
  busy: boolean
  error: string | null
  onBack: () => void
  onSubmit: (input: Partial<Record<FollowupField, string>>) => void
}) {
  const meta = STEPS[step.action]
  // The time first, then any text, whatever order the server listed them in.
  const names = (Object.keys(step.fields) as FollowupField[]).sort(
    (a, b) => Number(FIELDS[a].kind !== 'datetime') - Number(FIELDS[b].kind !== 'datetime'),
  )
  const required = (name: FollowupField) => step.fields[name] === 'required'
  const [values, setValues] = useState<Partial<Record<FollowupField, string>>>({})
  const [problem, setProblem] = useState<{ field: FollowupField; message: string } | null>(null)

  function submit() {
    for (const name of names) {
      const value = values[name]?.trim()
      if (!value) {
        if (!required(name)) continue
        return setProblem({ field: name, message: 'This is needed.' })
      }
      if (FIELDS[name].kind === 'datetime' && Date.parse(value) <= Date.now()) {
        return setProblem({ field: name, message: 'Pick a time in the future.' })
      }
    }
    setProblem(null)
    onSubmit(Object.fromEntries(names.flatMap((name) => (values[name]?.trim() ? [[name, values[name]!.trim()]] : []))))
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="mt-3.5 flex flex-col gap-3.5"
    >
      <FormError message={error} />
      {names.map((name) => {
        const field = FIELDS[name]
        const id = `followup-step-${name}`
        const bad = problem?.field === name
        return (
          <div key={name}>
            <label htmlFor={id} className="block text-label font-medium text-ink-2">
              {field.label}
              {!required(name) && <span className="font-normal text-ink-3"> (optional)</span>}
            </label>
            {field.kind === 'text' ? (
              <textarea
                id={id}
                rows={2}
                maxLength={name === 'completionRemarks' ? 5000 : 2000}
                value={values[name] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
                aria-invalid={bad}
                className="field-input mt-1.5 h-auto min-h-16 resize-y py-2 leading-6"
              />
            ) : (
              <ZonedDateTime
                id={id}
                value={values[name] ?? ''}
                timezone={timezone}
                invalid={bad}
                now={now}
                onChange={(iso) => setValues((v) => ({ ...v, [name]: iso }))}
              />
            )}
            {bad && <p className="mt-1 text-caption text-danger">{problem.message}</p>}
          </div>
        )
      })}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onBack} disabled={busy}>
          Undo
        </Button>
        <Button type="submit" variant={meta.tone === 'danger' ? 'danger' : 'primary'} loading={busy}>
          {busy ? 'Saving…' : meta.label}
        </Button>
      </div>
    </form>
  )
}
