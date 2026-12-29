import type { CrmDeal, CrmPipeline, DealStatus, DealStatusChoice, DealStatusShown, PipelineKind } from '@/crm/types'

/*
 * Deal statuses (backend docs/crm-statuses.md): labels short
 * enough for the card's bottom-left spot, their look, and who may choose what.
 */

/** How a status looks: the mark's colour and shape. Green fine or done, red wrong or closed out, neutral otherwise. */
export type StatusTone = 'good' | 'bad' | 'neutral'
export type StatusShape = 'dot' | 'pulse' | 'tick' | 'cross' | 'ban' | 'back'

export const DEAL_STATUS: Record<DealStatusShown, { label: string; tone: StatusTone; shape: StatusShape; help: string }> = {
  new: { label: 'New', tone: 'neutral', shape: 'dot', help: 'Just added; no one has worked on it yet' },
  active: { label: 'Active', tone: 'good', shape: 'dot', help: 'Being worked on' },
  followup: { label: 'Follow-up', tone: 'good', shape: 'pulse', help: 'A follow-up is scheduled' },
  missed: { label: 'Missed', tone: 'bad', shape: 'dot', help: 'The follow-up was missed' },
  to_approve: { label: 'To approve', tone: 'neutral', shape: 'dot', help: 'The follow-up is done and waits for approval' },
  no_answer: { label: 'No answer', tone: 'neutral', shape: 'dot', help: 'No one answered the last follow-up' },
  on_hold: { label: 'On hold', tone: 'neutral', shape: 'dot', help: 'Paused on purpose' },
  qualified: { label: 'Qualified', tone: 'good', shape: 'dot', help: 'A real opportunity' },
  won: { label: 'Won', tone: 'good', shape: 'tick', help: 'Won' },
  lost: { label: 'Lost', tone: 'bad', shape: 'cross', help: 'Lost' },
  disqualified: { label: 'Disqualified', tone: 'bad', shape: 'ban', help: 'Not a real deal' },
  reopened: { label: 'Reopened', tone: 'neutral', shape: 'back', help: 'Reopened after being closed' },
}

export const CLOSED_STATUSES: readonly DealStatus[] = ['won', 'lost', 'disqualified']
export const isClosed = (status: DealStatus | undefined) => !!status && CLOSED_STATUSES.includes(status)

/** What the card shows: while a follow-up is open, its state; otherwise the stored status. */
export function shownStatus(deal: Pick<CrmDeal, 'status' | 'followup'>): DealStatusShown {
  const status = deal.status ?? 'new'
  if (isClosed(status) || !deal.followup) return status
  if (deal.followup.status === 'failed') return 'missed'
  if (deal.followup.status === 'completed') return 'to_approve'
  return 'followup'
}

/** The choices in the Status picker and the Deal permissions card, in order. */
export const STATUS_CHOICES: { value: DealStatusChoice; label: string; needsReason: boolean }[] = [
  { value: 'active', label: 'Active', needsReason: false },
  { value: 'on_hold', label: 'On hold', needsReason: false },
  { value: 'qualified', label: 'Qualified', needsReason: false },
  { value: 'won', label: 'Won', needsReason: false },
  { value: 'lost', label: 'Lost', needsReason: true },
  { value: 'disqualified', label: 'Disqualified', needsReason: true },
  { value: 'reopen', label: 'Reopen', needsReason: false },
]

/** Whether a choice applies to this kind of pipeline (Qualified is for opportunities). */
export const choiceFits = (choice: DealStatusChoice, kind: PipelineKind | undefined) =>
  choice !== 'qualified' || kind === 'company'

/** Whether this person may choose `choice` here: the Owner always; others when the pipeline's toggle is on. */
export const mayChoose = (choice: DealStatusChoice, pipeline: Pick<CrmPipeline, 'statusPermissions'> | undefined, isOwner: boolean) =>
  isOwner || pipeline?.statusPermissions?.[choice] !== false
