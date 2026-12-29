import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AlertDialog } from '@/components/Alert'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/auth'
import { CRM_KEY, crmPipelinesQuery, setCrmDealStatus } from '@/lib/crm'
import {
  DEAL_STATUS,
  STATUS_CHOICES,
  choiceFits,
  isClosed,
  mayChoose,
  shownStatus,
  type StatusTone,
} from '@/lib/dealStatus'
import type { CrmDeal, DealStatusChoice } from '../types'

const TONE_DOT: Record<StatusTone, string> = { good: 'bg-secondary', bad: 'bg-danger', neutral: 'bg-ink-3', new: 'bg-info', reopened: 'bg-reopened' }

/**
 * The deal's Status in the drawer (backend docs/crm-statuses.md),
 * a list like the Owner's. It offers the hand choices the pipeline's Deal
 * permissions allow (the Owner gets all; Qualified only on opportunities), or
 * Reopen once the deal is closed. Locked while a follow-up is open. Lost and
 * Disqualified ask why; Reopen may say why.
 */
export function DealStatusPicker({ deal, disabled = false }: { deal: CrmDeal; disabled?: boolean }) {
  const queryClient = useQueryClient()
  const { user } = useSession()
  const pipelines = useQuery(crmPipelinesQuery())
  const pipeline = pipelines.data?.find((p) => p.id === deal.pipelineId)
  const isOwner = user.role === 'owner'
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  /** The choice waiting for its reason. */
  const [asking, setAsking] = useState<DealStatusChoice | null>(null)
  const [reason, setReason] = useState('')
  const [reasonProblem, setReasonProblem] = useState<string | null>(null)
  /** Set when saving from the dialog failed: its own close after confirming is skipped. */
  const keepDialog = useRef(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Close the list only, not the drawer.
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const status = deal.status ?? 'new'
  const closed = isClosed(status)
  const shown = DEAL_STATUS[shownStatus(deal)]
  const locked = !closed && !!deal.followup
  const choices = STATUS_CHOICES.filter(
    (choice) =>
      (closed ? choice.value === 'reopen' : choice.value !== 'reopen') &&
      choiceFits(choice.value, deal.kind) &&
      mayChoose(choice.value, pipeline, isOwner),
  )
  const askingMeta = STATUS_CHOICES.find((choice) => choice.value === asking)

  async function save(choice: DealStatusChoice, why?: string) {
    await setCrmDealStatus(deal.id, choice, why)
    await queryClient.invalidateQueries({ queryKey: CRM_KEY })
  }

  const message = (caught: unknown) =>
    caught instanceof ApiError && caught.status !== 500 ? caught.message : 'Couldn’t change the status.'

  async function pick(choice: DealStatusChoice) {
    setOpen(false)
    setProblem(null)
    if (choice === 'lost' || choice === 'disqualified' || choice === 'reopen') {
      setReason('')
      setReasonProblem(null)
      setAsking(choice)
      return
    }
    setSaving(true)
    try {
      await save(choice)
    } catch (caught) {
      setProblem(message(caught))
    } finally {
      setSaving(false)
    }
  }

  const label = (
    <span className="flex min-w-0 items-center gap-2">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${TONE_DOT[shown.tone]}`} />
      <span className="truncate text-ink">{saving ? 'Saving…' : shown.label}</span>
    </span>
  )

  if (disabled) return label

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((next) => !next)}
        disabled={saving || locked || choices.length === 0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Status: ${shown.label}`}
        title={locked ? 'Locked while a follow-up is open' : undefined}
        className="btn btn-secondary flex h-9 w-full items-center justify-between px-3 text-body font-normal disabled:opacity-60"
      >
        {label}
        {locked ? (
          <Lock size={14} strokeWidth={2} aria-hidden className="shrink-0 text-ink-3" />
        ) : (
          <ChevronDown
            size={15}
            strokeWidth={2}
            aria-hidden
            className={`shrink-0 text-ink-3 transition-transform duration-press ${open ? 'rotate-180' : ''}`}
          />
        )}
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Status"
          className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg bg-surface py-1 shadow-dialog"
        >
          {choices.map((choice) => {
            const isSelected = choice.value === status
            return (
              <li key={choice.value} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => (isSelected ? setOpen(false) : void pick(choice.value))}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-body ${
                    isSelected
                      ? 'bg-secondary-soft font-medium text-secondary-text'
                      : 'text-ink-2 hover:bg-surface-hover hover:text-ink'
                  }`}
                >
                  <span className="flex-1 truncate">{choice.label}</span>
                  {isSelected && <Check size={14} strokeWidth={2} aria-hidden />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {locked && <p className="mt-1 text-caption text-ink-3">Locked until the follow-up is done or cancelled.</p>}
      {!locked && choices.length === 0 && (
        <p className="mt-1 text-caption text-ink-3">The pipeline doesn’t let you change this status.</p>
      )}
      {problem && <p className="mt-1 text-caption text-danger">{problem}</p>}
      <AlertDialog
        open={asking !== null}
        onOpenChange={(next) => {
          if (!next && keepDialog.current) {
            keepDialog.current = false
            return
          }
          if (!next) setAsking(null)
        }}
        tone={asking === 'lost' || asking === 'disqualified' ? 'danger' : undefined}
        icon={null}
        width="compact"
        title={
          asking === 'reopen'
            ? `Reopen ${deal.name}?`
            : asking === 'disqualified'
              ? `Disqualify ${deal.name}?`
              : `Mark ${deal.name} as lost?`
        }
        description={
          <div className="flex flex-col gap-2 text-left">
            <span>
              {asking === 'reopen'
                ? 'It comes back as Reopened and can be worked on again.'
                : asking === 'disqualified'
                  ? 'Its card is covered and can’t be opened until someone reopens it.'
                  : 'It closes as lost. It stays on the board and can be reopened later.'}
            </span>
            <textarea
              id={`status-reason-${deal.id}`}
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              aria-invalid={!!reasonProblem}
              aria-label={asking === 'reopen' ? 'Why reopen it (optional)' : 'Reason'}
              placeholder={
                asking === 'disqualified'
                  ? 'Wrong fit, spam, no budget…'
                  : asking === 'lost'
                    ? 'Went with a competitor, too expensive…'
                    : 'Why reopen it? (optional)'
              }
              className="field-input mt-1 h-auto min-h-20 w-full resize-y py-2 leading-6"
            />
            {reasonProblem && <span className="text-caption text-danger">{reasonProblem}</span>}
          </div>
        }
        confirmLabel={asking === 'reopen' ? 'Reopen' : asking === 'disqualified' ? 'Disqualify' : 'Mark lost'}
        pendingLabel="Saving…"
        onConfirm={async () => {
          if (!asking) return
          const why = reason.trim()
          if (askingMeta?.needsReason && !why) {
            keepDialog.current = true
            setReasonProblem('Say why.')
            return
          }
          setReasonProblem(null)
          try {
            await save(asking, why || undefined)
            setAsking(null)
          } catch (caught) {
            keepDialog.current = true
            setReasonProblem(message(caught))
          }
        }}
      />
    </div>
  )
}
