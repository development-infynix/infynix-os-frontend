import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Info, PhoneCall, Plus, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { FormError, FormField } from '@/components/FormField'
import { ApiError } from '@/lib/api'
import { hasAccess } from '@/lib/access'
import { useSession } from '@/lib/auth'
import { CRM_KEY } from '@/lib/crm'
import {
  CALENDAR_KEY,
  calendarContextQuery,
  createCalendarEvent,
  dealFollowupsQuery,
  type CalendarEvent,
} from '@/calendar/api'
import { FollowupDetails, FollowupResult } from '@/calendar/components/EventDrawer'
import { FollowupSteps } from '@/calendar/components/FollowupSteps'
import { StatusTag } from '@/calendar/components/StatusTag'
import { statusAt, useStatusClock } from '@/calendar/lib/live-status'
import { dayLabel, newDue } from '@/calendar/components/FollowupForm'
import { formatStampIn, wallParts, zonedInstant } from '@/calendar/lib/zoned'
import type { CrmDeal } from '../types'

/**
 * Create follow-up, from the deal drawer (docs/pipeline-module.md Part 6 phase 2).
 * The deal fixes the pipeline, the client and the person: a follow-up always
 * goes to the deal's owner (F11). Managers and staff see only their own deals,
 * so it's theirs; the Owner's goes to whoever owns the deal. Only the title,
 * the time and notes are asked, in a form that opens in place under Remarks.
 */
export function DealFollowupCreator({
  deal,
  pipelineName,
  startSignal = 0,
}: {
  deal: CrmDeal
  pipelineName: string
  /** Bumped by the drawer's More › Schedule follow-up: opens the form. */
  startSignal?: number
}) {
  const session = useSession()
  const queryClient = useQueryClient()
  const headingId = useId()
  const canCreate =
    hasAccess(session, 'calendar') && hasAccess(session, 'calendar.followup') && hasAccess(session, 'crm')
  const context = useQuery({ ...calendarContextQuery(), enabled: canCreate })
  const timezone = context.data?.timezone
  // One active follow-up per deal: while there is one, it shows here instead of the button.
  const active = useQuery({ ...dealFollowupsQuery(deal.id), enabled: canCreate })
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<{ title?: string; due?: string }>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const handledSignal = useRef(startSignal)
  const formRef = useRef<HTMLDivElement>(null)

  // More › Schedule follow-up: open the form once the timezone is known, and bring it into view.
  useEffect(() => {
    if (startSignal === handledSignal.current || !timezone) return
    handledSignal.current = startSignal
    start()
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs per signal
  }, [startSignal, timezone])

  if (!canCreate) return null
  const viewerId = session.user.id
  const owner = deal.ownerId
  const now = timezone ? wallParts(Date.now(), timezone) : null

  function start() {
    if (!timezone || !now) return
    const due = newDue(now.date, now, timezone)
    setTitle('')
    setDate(due.date)
    setTime(due.time)
    setNotes('')
    setErrors({})
    setServerError(null)
    setOpen(true)
  }

  async function create() {
    if (!timezone || !owner) return
    const next: { title?: string; due?: string } = {}
    if (!title.trim()) next.title = 'Give the follow-up a title'
    let when: Date | null = null
    if (!date || !time) next.due = 'Set when to follow up'
    else {
      when = zonedInstant(date, time, timezone)
      if (when.getTime() <= Date.now())
        next.due = `Pick a time in the future. It’s ${wallParts(Date.now(), timezone).time} now.`
    }
    setErrors(next)
    if (Object.keys(next).length || !when) return
    setSaving(true)
    setServerError(null)
    try {
      await createCalendarEvent({
        type: 'followup',
        title: title.trim(),
        description: notes.trim(),
        dueAt: when.toISOString(),
        dealId: deal.id,
        assigneeId: owner,
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: CRM_KEY }),
        queryClient.invalidateQueries({ queryKey: CALENDAR_KEY }),
      ])
      // The new one shows at the top of the details, open and ready for its steps; the button goes.
      setOpen(false)
    } catch (cause) {
      setServerError(
        cause instanceof ApiError && cause.status !== 500 ? cause.message : 'Couldn’t create it. Try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  const forWhom = owner ? (owner === viewerId ? 'you' : (deal.ownerName ?? 'the deal’s owner')) : null

  // The button (and its form) only when the deal has no active follow-up; it comes back once that is approved or cancelled.
  const showCreate = open || (active.isSuccess && active.data.length === 0)

  return (
    <>
      {/* One box that is first the button, then the form: the button's row becomes the form's header. */}
      {showCreate && (
        // The remarks card's footer: a row with the button, which becomes the form's header when it opens.
        <div ref={formRef} className="border-t border-line">
          {open ? (
            <div className="flex h-10 items-center gap-2 border-b border-line bg-canvas/50 pr-1.5 pl-3.5">
              <PhoneCall size={14} strokeWidth={2} aria-hidden className="text-ink-3" />
              <h3 id={headingId} className="flex-1 text-caption font-semibold text-ink-2">
                New follow-up
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={saving}
                aria-label="Close the follow-up form"
                className="grid size-7 cursor-pointer place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
              >
                <X size={15} strokeWidth={2} aria-hidden />
              </button>
            </div>
          ) : (
            // A quiet footer in the remarks card's own voice: what's next on the left, the action on the
            // right as a text action like the header's pen, not a separate button.
            <div className="flex h-10 items-center gap-2 pr-1.5 pl-3.5">
              {!owner && (
                <p className="min-w-0 truncate text-caption text-ink-3">Assign this deal to schedule a follow-up</p>
              )}
              <button
                type="button"
                onClick={start}
                disabled={!owner || !timezone}
                className="ml-auto inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-label font-semibold text-secondary-text transition-colors hover:bg-secondary-soft disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <Plus size={14} strokeWidth={2.25} aria-hidden />
                Schedule follow-up
              </button>
            </div>
          )}

          {/* Opens in place (grid rows 0fr → 1fr); hidden fields stay out of the tab order. */}
          <div
            className={`grid transition-[grid-template-rows] duration-enter ease-out-expo ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
            inert={!open}
          >
            <div className="min-h-0 overflow-hidden">
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault()
                  void create()
                }}
                onKeyDown={(e) => {
                  // Escape folds the form without closing the drawer.
                  if (e.key === 'Escape' && !saving) {
                    e.preventDefault()
                    e.stopPropagation()
                    setOpen(false)
                  }
                }}
                className="flex flex-col gap-4 p-3.5"
              >
                <FormError message={serverError} />
                <p className="text-label text-ink-2">
                  <span className="font-medium text-ink">{deal.name}</span> · {pipelineName} · for{' '}
                  <span className="font-medium text-ink">{forWhom}</span>
                </p>

                <FormField label="Title" htmlFor={`${headingId}-title`} error={errors.title}>
                  <input
                    id={`${headingId}-title`}
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    aria-invalid={!!errors.title}
                    placeholder="e.g. Call about the quote"
                    className="field-input"
                  />
                </FormField>

                <FormField
                  label="Follow up on"
                  error={errors.due}
                  hint={timezone ? `Time is in ${timezone.replaceAll('_', ' ')}.` : undefined}
                >
                  <div className="grid grid-cols-[1fr_7rem] gap-2">
                    <input
                      type="date"
                      aria-label="Follow-up date"
                      value={date}
                      min={now?.date}
                      onChange={(e) => setDate(e.target.value)}
                      aria-invalid={!!errors.due}
                      className="field-input tabular-nums"
                    />
                    <input
                      type="time"
                      aria-label="Follow-up time"
                      value={time}
                      min={date === now?.date ? now?.time : undefined}
                      onChange={(e) => setTime(e.target.value)}
                      aria-invalid={!!errors.due}
                      className="field-input tabular-nums"
                    />
                  </div>
                  {owner && owner !== viewerId && date && time && (
                    <div
                      role="note"
                      className="mt-2 flex items-start gap-2.5 rounded-lg bg-secondary-soft/50 px-3 py-2.5 text-label text-ink"
                    >
                      <Info size={16} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-secondary-text" />
                      <span>
                        {forWhom} can mark this follow-up completed or failed only from{' '}
                        <span className="font-medium">{dayLabel(date)}</span>. It’s due at{' '}
                        <span className="font-medium tabular-nums">{time}</span>.
                      </span>
                    </div>
                  )}
                </FormField>

                <FormField label="Notes (optional)" htmlFor={`${headingId}-notes`}>
                  <textarea
                    id={`${headingId}-notes`}
                    rows={3}
                    maxLength={2000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="What to talk about"
                    className="field-input h-auto min-h-20 resize-y py-2 leading-6"
                  />
                </FormField>

                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setOpen(false)} disabled={saving}>
                    Cancel
                  </Button>
                  <Button size="sm" type="submit" variant="primary" loading={saving}>
                    {saving ? 'Creating…' : 'Create follow-up'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/**
 * The deal's active follow-up, at the top of the deal's details (the button
 * that creates one stays under Remarks, shown only when there's none).
 */
export function DealActiveFollowup({ dealId }: { dealId: string }) {
  const session = useSession()
  const canUse = hasAccess(session, 'calendar') && hasAccess(session, 'calendar.followup') && hasAccess(session, 'crm')
  const context = useQuery({ ...calendarContextQuery(), enabled: canUse })
  const [collapsedId, setCollapsedId] = useState<string | null>(null)
  const timezone = context.data?.timezone
  if (!canUse || !timezone) return null
  return (
    <DealFollowupList
      dealId={dealId}
      timezone={timezone}
      viewerId={session.user.id}
      collapsedId={collapsedId}
      onCollapse={setCollapsedId}
    />
  )
}

/**
 * The deal's active follow-up: a row (title, status, when) open in place on
 * the same Status steps and boxes as the calendar's drawer (it's the same
 * follow-up, so a change in either place shows in both). Once it's approved
 * or cancelled it leaves this list for the deal's History.
 */
function DealFollowupList({
  dealId,
  timezone,
  viewerId,
  collapsedId,
  onCollapse,
}: {
  dealId: string
  timezone: string
  viewerId: string
  collapsedId: string | null
  onCollapse: (id: string | null) => void
}) {
  const queryClient = useQueryClient()
  const list = useQuery(dealFollowupsQuery(dealId))
  // Statuses follow the clock here too (a follow-up fails at its time, the assignee's steps open on its day).
  const now = useStatusClock(list.data)
  const items = useMemo(
    () => (list.data ?? []).map((event) => ({ ...event, effectiveStatus: statusAt(event, now) })),
    [list.data, now],
  )
  // The server lists the steps: reload once when the clock moves one on.
  const moved = (list.data ?? []).some(
    (e) =>
      statusAt(e, now) !== e.effectiveStatus ||
      (e.status === 'follow_up' &&
        !!e.dueDayStart &&
        Date.parse(e.dueDayStart) <= now &&
        Date.parse(e.dueDayStart) > list.dataUpdatedAt),
  )
  useEffect(() => {
    if (moved) void queryClient.invalidateQueries({ queryKey: [...CALENDAR_KEY, 'deal', dealId] })
  }, [moved]) // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: CALENDAR_KEY }),
      queryClient.invalidateQueries({ queryKey: CRM_KEY }),
    ])

  if (!items.length) return null
  return (
    <ul className="mb-4 flex flex-col gap-2" aria-label="Active follow-up on this deal">
      {items.map((event) => (
        <DealFollowupRow
          key={event.id}
          event={event}
          timezone={timezone}
          now={now}
          viewerId={viewerId}
          open={collapsedId !== event.id}
          onToggle={() => onCollapse(collapsedId === event.id ? null : event.id)}
          onChanged={refresh}
        />
      ))}
    </ul>
  )
}

function DealFollowupRow({
  event,
  timezone,
  now,
  viewerId,
  open,
  onToggle,
  onChanged,
}: {
  event: CalendarEvent
  timezone: string
  now: number
  viewerId: string
  open: boolean
  onToggle: () => void
  onChanged: () => Promise<unknown>
}) {
  const bodyId = useId()
  const status = event.effectiveStatus
  return (
    <li className="overflow-hidden rounded-xl bg-surface shadow-lift">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-surface-hover/60"
      >
        <PhoneCall size={14} strokeWidth={2} aria-hidden className="shrink-0 text-ink-3" />
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate text-body font-medium ${status === 'cancelled' ? 'text-ink-3 line-through' : 'text-ink'}`}
          >
            {event.title}
          </span>
          <span className={`block text-caption tabular-nums ${status === 'failed' ? 'text-danger/75' : 'text-ink-3'}`}>
            {formatStampIn(event.endsAt, timezone)}
            {event.assigneeName && ` · ${event.assigneeId === viewerId ? 'you' : event.assigneeName}`}
          </span>
        </span>
        <StatusTag status={status} />
      </button>
      <div
        id={bodyId}
        className={`grid transition-[grid-template-rows] duration-enter ease-out-expo ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
        inert={!open}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-3 border-t border-line bg-canvas px-3 py-3 [&>*]:shrink-0">
            <FollowupSteps event={event} timezone={timezone} now={now} viewerId={viewerId} onChanged={onChanged} />
            <FollowupDetails event={event} timezone={timezone} viewerId={viewerId} />
            <FollowupResult event={event} />
            {event.description && (
              <div className="rounded-xl bg-surface px-3.5 py-3 shadow-lift">
                <p className="text-caption font-semibold text-ink-2">Notes</p>
                <p className="mt-1 text-body leading-6 break-words whitespace-pre-wrap text-ink">{event.description}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}
