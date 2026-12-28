import { useQuery } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/Button'
import { ExpandPicker } from '@/components/ExpandPicker'
import { FormError, FormField } from '@/components/FormField'
import { ApiError } from '@/lib/api'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { dealNoun } from '@/lib/crm'
import type { PipelineKind } from '@/crm/types'
import {
  followupAssigneesQuery,
  followupDealsQuery,
  followupPipelinesQuery,
  type CalendarEvent,
  type FollowupDealOption,
  type FollowupInput,
} from '../api'
import { StatusTag } from './StatusTag'
import type { TaskViewer } from './TaskForm'
import { wallParts, zonedInstant } from '../lib/zoned'

interface FollowupFormProps {
  /** The follow-up being edited; null for a new one. */
  event: CalendarEvent | null
  /** The day picked on the calendar (a new follow-up is on it). */
  day: string
  timezone: string
  viewer: TaskViewer
  onCancel: () => void
  onSubmit: (input: FollowupInput) => Promise<void>
}

interface FieldErrors {
  title?: string
  pipeline?: string
  assignee?: string
  deal?: string
  due?: string
}

/** "Thu, 25 Dec" for a picked `YYYY-MM-DD` (already a company-timezone day). */
export function dayLabel(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  )
}

/** A new follow-up's time: 10:00 on the picked day, or an hour from now when that's passed (§3). */
export function newDue(day: string, now: { date: string; time: string }, timezone: string) {
  const date = day < now.date ? now.date : day
  if (date === now.date && now.time >= '10:00') {
    return wallParts(zonedInstant(now.date, now.time, timezone).getTime() + 60 * 60_000, timezone)
  }
  return { date, time: '10:00' }
}

/**
 * Create and edit a follow-up (docs/pipeline-module.md Part 6 §3). Creating is a
 * cascade: the pipeline unlocks who it's for (people on that pipeline), which
 * unlocks the client, or the company in an Opportunities pipeline (their deals there). Without the Clients menu the
 * assignee is locked to the viewer (F7). Editing works the same way, starting
 * from the current choices, so the assignee always owns the deal (F11).
 */
export function FollowupForm({ event, day, timezone, viewer, onCancel, onSubmit }: FollowupFormProps) {
  const [now] = useState(() => wallParts(Date.now(), timezone))
  const due = event ? wallParts(Date.parse(event.endsAt), timezone) : newDue(day, now, timezone)
  const [title, setTitle] = useState(event?.title ?? '')
  const [pipelineId, setPipelineId] = useState(event?.pipelineId ?? '')
  const [assigneeId, setAssigneeId] = useState(event?.assigneeId ?? '')
  const [deal, setDeal] = useState<FollowupDealOption | null>(
    event?.dealId
      ? {
          id: event.dealId,
          clientName: event.clientName ?? (event.pipelineKind === 'company' ? 'Deleted company' : 'Deleted client'),
          stageName: '',
        }
      : null,
  )
  const [date, setDate] = useState(due.date)
  const [time, setTime] = useState(due.time)
  const [notes, setNotes] = useState(event?.description ?? '')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  /** The one picker expanded in place (an accordion); picking a value opens the next. */
  const [expanded, setExpanded] = useState<'pipeline' | 'assignee' | 'deal' | null>(null)
  const toggle = (field: 'pipeline' | 'assignee' | 'deal') =>
    setExpanded((current) => (current === field ? null : field))

  const pipelines = useQuery(followupPipelinesQuery())
  const assignees = useQuery({ ...followupAssigneesQuery(pipelineId), enabled: !!pipelineId })
  const selfOnly = pipelines.data?.selfOnly ?? false

  // F7: locked to yourself, so pick yourself as soon as the pipeline is chosen
  // (an edit keeps its current person until the pipeline changes).
  useEffect(() => {
    if (!selfOnly || !pipelineId || (event && pipelineId === event.pipelineId)) return
    setAssigneeId(viewer.id)
  }, [event, selfOnly, pipelineId, viewer.id])

  async function submit() {
    const next: FieldErrors = {}
    if (!title.trim()) next.title = 'Give the follow-up a title'
    if (!pipelineId) next.pipeline = 'Choose a pipeline'
    else if (!assigneeId) next.assignee = 'Choose who will follow up'
    else if (!deal) next.deal = `Choose the ${subject}`
    let when: Date | null = null
    if (!date || !time) next.due = 'Set when to follow up'
    else {
      when = zonedInstant(date, time, timezone)
      const unchanged = event && when.getTime() === Date.parse(event.endsAt)
      if (!unchanged && when.getTime() <= Date.now()) {
        next.due = `Pick a time in the future. It’s ${wallParts(Date.now(), timezone).time} now.`
      }
    }
    setErrors(next)
    if (Object.keys(next).length || !when) return

    const input: FollowupInput = {
      title: title.trim(),
      description: notes.trim(),
      dueAt: when.toISOString(),
      dealId: deal?.id ?? '',
      assigneeId,
    }
    setSaving(true)
    setServerError(null)
    try {
      await onSubmit(input)
    } catch (cause) {
      setServerError(cause instanceof ApiError && cause.status !== 500 ? cause.message : 'Couldn’t save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  // Until the lists load, an edit shows its current pipeline and person by name.
  const pipelineName =
    pipelines.data?.items.find((p) => p.id === pipelineId)?.name ??
    (event && pipelineId === event.pipelineId ? event.pipelineName : undefined)
  // An Opportunities pipeline's deals are companies: the deal field says "Company".
  const pipelineKind =
    pipelines.data?.items.find((p) => p.id === pipelineId)?.kind ??
    (event && pipelineId === event.pipelineId ? event.pipelineKind : null) ??
    'client'
  const subject = pipelineKind === 'company' ? 'company' : 'client'
  const subjectLabel = pipelineKind === 'company' ? 'Company' : 'Client'
  const assignee =
    assignees.data?.items.find((person) => person.id === assigneeId) ??
    (event && assigneeId === event.assigneeId && event.assigneeName
      ? { id: assigneeId, fullName: event.assigneeName }
      : undefined)
  const noAssignees = !!pipelineId && assignees.isSuccess && assignees.data.items.length === 0

  return (
    <form
      noValidate
      aria-busy={saving}
      onSubmit={(formEvent) => {
        formEvent.preventDefault()
        void submit()
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto bg-canvas px-5 py-5 [&>*]:shrink-0">
        <FormError message={serverError} />

        <FormField label="Title" htmlFor="followup-title" error={errors.title}>
          <input
            id="followup-title"
            autoFocus={!event}
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={!!errors.title}
            placeholder="e.g. Call about the quote"
            className="field-input"
          />
        </FormField>

        {!event && (
          <FormField label="Status">
            <div className="flex h-10 items-center">
              <StatusTag status="follow_up" />
            </div>
          </FormField>
        )}

        <>
          {selfOnly && (
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-lg bg-secondary-soft/50 px-3 py-2.5 text-label text-ink"
            >
              <Info size={16} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-secondary-text" />
              You can only assign follow-ups to yourself because you don’t have access to Clients.
            </div>
          )}

          <FormField label="Pipeline" error={errors.pipeline}>
            <ExpandPicker
              label="Pipeline"
              open={expanded === 'pipeline'}
              onToggle={() => toggle('pipeline')}
              disabled={saving}
              loading={pipelines.isPending}
              placeholder="Choose a pipeline"
              value={pipelineName ?? null}
              selected={pipelineId}
              emptyText="You aren’t on any pipeline yet."
              options={(pipelines.data?.items ?? []).map((p) => ({ value: p.id, label: p.name }))}
              onPick={(value) => {
                if (value !== pipelineId) {
                  setPipelineId(value)
                  setAssigneeId(selfOnly ? viewer.id : '')
                  setDeal(null)
                }
                // Next in the cascade: who it's for (or the client when that's fixed to you).
                setExpanded(selfOnly ? 'deal' : 'assignee')
              }}
            />
          </FormField>

          <FormField
            label="Assign to"
            error={errors.assignee ?? (noAssignees ? 'No one on this pipeline can take follow-ups.' : undefined)}
            hint={pipelineId ? 'People on this pipeline.' : undefined}
          >
            {selfOnly ? (
              <p className="flex h-10 items-center rounded-md bg-surface px-3 text-body text-ink shadow-[inset_0_0_0_1px_var(--line-strong)]">
                {viewer.fullName} (you)
              </p>
            ) : (
              <ExpandPicker
                label="Assign to"
                open={expanded === 'assignee'}
                onToggle={() => toggle('assignee')}
                disabled={saving || !pipelineId}
                loading={assignees.isPending}
                placeholder={pipelineId ? 'Choose a person' : 'Choose a pipeline first'}
                value={
                  assignee ? (
                    <>
                      {assignee.fullName}
                      {assignee.id === viewer.id && <span className="text-ink-3"> (you)</span>}
                    </>
                  ) : null
                }
                selected={assigneeId}
                emptyText="No one on this pipeline can take follow-ups."
                options={(assignees.data?.items ?? []).map((person) => ({
                  value: person.id,
                  label: person.id === viewer.id ? `${person.fullName} (you)` : person.fullName,
                  meta: <span className="capitalize">{person.role}</span>,
                }))}
                onPick={(value) => {
                  if (value !== assigneeId) {
                    setAssigneeId(value)
                    setDeal(null)
                  }
                  setExpanded('deal')
                }}
              />
            )}
          </FormField>

          <FormField
            label={subjectLabel}
            error={errors.deal}
            hint={assigneeId ? `Their ${dealNoun(pipelineKind, { plural: true, lower: true })} in this pipeline.` : undefined}
          >
            <DealPicker
              kind={pipelineKind}
              pipelineId={pipelineId}
              assigneeId={assigneeId}
              value={deal}
              open={expanded === 'deal'}
              onToggle={() => toggle('deal')}
              onChange={(picked) => {
                setDeal(picked)
                setExpanded(null)
              }}
              disabled={saving || !pipelineId || !assigneeId}
            />
          </FormField>
        </>

        <FormField label="Follow up on" error={errors.due} hint={`Time is in ${timezone.replaceAll('_', ' ')}.`}>
          <div className="grid grid-cols-[1fr_7rem] gap-2">
            <input
              type="date"
              aria-label="Follow-up date"
              value={date}
              min={now.date}
              onChange={(e) => setDate(e.target.value)}
              aria-invalid={!!errors.due}
              className="field-input tabular-nums"
            />
            <input
              type="time"
              aria-label="Follow-up time"
              value={time}
              min={date === now.date ? now.time : undefined}
              onChange={(e) => setTime(e.target.value)}
              aria-invalid={!!errors.due}
              className="field-input tabular-nums"
            />
          </div>
          {/* The assignee can only complete or fail it from its day (the creator and Owner any time). */}
          {assigneeId && assigneeId !== viewer.id && date && time && (
            <div
              role="note"
              className="mt-2 flex items-start gap-2.5 rounded-lg bg-secondary-soft/50 px-3 py-2.5 text-label text-ink"
            >
              <Info size={16} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-secondary-text" />
              <span>
                {assignee?.fullName ?? 'The assignee'} can mark this follow-up completed or failed only from{' '}
                <span className="font-medium">{dayLabel(date)}</span>. It’s due at{' '}
                <span className="font-medium tabular-nums">{time}</span>.
              </span>
            </div>
          )}
        </FormField>

        <FormField label="Notes (optional)" htmlFor="followup-notes">
          <textarea
            id="followup-notes"
            rows={4}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What to talk about"
            className="field-input h-auto min-h-20 resize-y py-2 leading-6"
          />
        </FormField>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3.5">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {saving ? 'Saving…' : event ? 'Save changes' : 'Create follow-up'}
        </Button>
      </div>
    </form>
  )
}

/** The client: the assignee's deals in the pipeline, searched on the server, in an expanding picker. */
function DealPicker({
  kind,
  pipelineId,
  assigneeId,
  value,
  open,
  onToggle,
  onChange,
  disabled,
}: {
  kind: PipelineKind
  pipelineId: string
  assigneeId: string
  value: FollowupDealOption | null
  open: boolean
  onToggle: () => void
  onChange: (deal: FollowupDealOption) => void
  disabled: boolean
}) {
  const [query, setQuery] = useState('')
  const needle = useDebouncedValue(query.trim(), 300)
  const {
    data = [],
    isFetching,
    isPending,
  } = useQuery({
    ...followupDealsQuery(pipelineId, assigneeId, needle),
    enabled: open && !!pipelineId && !!assigneeId,
  })
  // A new person or pipeline starts a fresh search.
  useEffect(() => setQuery(''), [pipelineId, assigneeId])

  return (
    <ExpandPicker
      label={kind === 'company' ? 'Company' : 'Client'}
      open={open}
      onToggle={onToggle}
      disabled={disabled}
      loading={isPending || isFetching}
      placeholder={disabled ? 'Choose who it’s for first' : `Choose a ${kind === 'company' ? 'company' : 'client'}`}
      value={
        value ? (
          <>
            {value.clientName}
            {value.stageName && <span className="text-ink-3"> · {value.stageName}</span>}
          </>
        ) : null
      }
      selected={value?.id ?? ''}
      emptyText={
        needle
          ? `No ${kind === 'company' ? 'company' : 'client'} matches.`
          : `They have no ${dealNoun(kind, { plural: true, lower: true })} in this pipeline.`
      }
      options={data.map((deal) => ({ value: deal.id, label: deal.clientName, meta: deal.stageName }))}
      onPick={(id) => {
        const picked = data.find((deal) => deal.id === id)
        if (picked) onChange(picked)
      }}
      search={{ query, onQuery: setQuery, placeholder: 'Search by name, email or phone', fetching: isFetching }}
    />
  )
}
