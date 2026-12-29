import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Check, ChevronsRight, IndianRupee, Mail, Phone, SlidersHorizontal } from 'lucide-react'
import { memo, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import type { CrmDeal, CrmDealFollowupBadge } from '../types'

export interface KanbanCardProps {
  deal: CrmDeal
  /** Select mode: a select circle replaces the options button. */
  selectable?: boolean
  selected?: boolean
  onToggleSelect?: (id: string) => void
  onView?: (deal: CrmDeal) => void
  onOptions?: (deal: CrmDeal, anchor: HTMLElement) => void
  /** Flash after a search result jumps to this card. */
  highlighted?: boolean
  /** The floating copy under the pointer while dragging. */
  overlay?: boolean
}

/**
 * Keys pressed on a button inside the card must not reach the card's drag
 * listeners, or Enter on "View" would pick the card up instead.
 */
const keepKeys = (event: KeyboardEvent) => event.stopPropagation()

/** One deal on the board: client name, contact details, added date, View. */
export const KanbanCard = memo(function KanbanCard({
  deal,
  selectable = false,
  selected = false,
  onToggleSelect,
  onView,
  onOptions,
  highlighted = false,
  overlay = false,
}: KanbanCardProps) {
  return (
    <article
      aria-label={deal.name}
      onClick={selectable ? () => onToggleSelect?.(deal.id) : undefined}
      // Raised like the buttons (card-3d); the drag copy swaps in the bigger dialog shadow. Selection and the
      // search highlight use an outline, not a ring: a ring is a box-shadow and would flatten the card.
      className={`card-3d rounded-xl p-4 ${overlay ? 'rotate-[1.5deg] cursor-grabbing shadow-dialog' : ''} ${
        selectable ? 'cursor-pointer' : ''
      } ${selected || highlighted ? 'outline-2 outline-secondary' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate text-body font-semibold text-ink">{deal.name}</h3>
        {selectable ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={selected}
            aria-label={`Select ${deal.name}`}
            onClick={(event) => {
              event.stopPropagation()
              onToggleSelect?.(deal.id)
            }}
            onKeyDown={keepKeys}
            className={`grid size-5 shrink-0 place-items-center rounded-full border transition-colors ${
              selected
                ? 'border-secondary bg-secondary text-on-secondary'
                : 'border-line-strong text-transparent hover:border-ink-3'
            }`}
          >
            <Check size={12} strokeWidth={3} aria-hidden />
          </button>
        ) : onOptions ? (
          <button
            type="button"
            aria-label={`Options for ${deal.name}`}
            title="Options"
            aria-haspopup="menu"
            onClick={(event) => {
              event.stopPropagation()
              onOptions?.(deal, event.currentTarget)
            }}
            onKeyDown={keepKeys}
            className="-mt-1 -mr-1 grid size-7 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <SlidersHorizontal size={15} strokeWidth={2} aria-hidden />
          </button>
        ) : null}
      </div>

      <dl className="mt-2 flex flex-col gap-1">
        <ContactRow icon={<Phone size={14} strokeWidth={2} aria-hidden />} label="Phone">
          {deal.phone ?? <span className="text-ink-3">No phone</span>}
        </ContactRow>
        <ContactRow icon={<Mail size={14} strokeWidth={2} aria-hidden />} label="Email">
          {deal.email ?? <span className="text-ink-3">No email</span>}
        </ContactRow>
      </dl>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        {/* Bottom left: the follow-up and the payment status (taking turns when there are both), else the owner. */}
        {deal.followup && deal.paymentStatus ? (
          <AlternatingMarks
            first={<FollowupMark followup={deal.followup} owner={deal.ownerName} />}
            second={<PaymentMark status={deal.paymentStatus} owner={deal.ownerName} />}
          />
        ) : deal.followup ? (
          <FollowupMark followup={deal.followup} owner={deal.ownerName} />
        ) : deal.paymentStatus ? (
          <PaymentMark status={deal.paymentStatus} owner={deal.ownerName} />
        ) : (
          <p
            className={`min-w-0 truncate text-caption ${deal.ownerName ? 'font-medium text-ink-2' : 'text-ink-3'}`}
            title={deal.ownerName ? `Owner: ${deal.ownerName}` : 'No owner yet'}
          >
            {deal.ownerName ?? 'Unassigned'}
          </p>
        )}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onView?.(deal)
            }}
            onKeyDown={keepKeys}
            className="btn btn-secondary h-7 gap-1 px-2.5 text-label"
          >
            View
            <ChevronsRight size={14} strokeWidth={2} aria-hidden />
          </button>
        </div>
      </div>
    </article>
  )
})

/*
 * One clock for every card, so marks on the board swap together rather than
 * each card running its own timer.
 */
const SWAP_MS = 3000
let swapTick = 0
const swapListeners = new Set<() => void>()
let swapTimer: ReturnType<typeof setInterval> | null = null
function subscribeSwap(listener: () => void) {
  swapListeners.add(listener)
  if (!swapTimer) {
    swapTimer = setInterval(() => {
      swapTick += 1
      swapListeners.forEach((notify) => notify())
    }, SWAP_MS)
  }
  return () => {
    swapListeners.delete(listener)
    if (swapListeners.size === 0 && swapTimer) {
      clearInterval(swapTimer)
      swapTimer = null
    }
  }
}

/**
 * Two marks sharing one spot (a follow-up and the payment status): they take
 * turns every few seconds with a cross-fade (an instant swap with reduced
 * motion). Both stay in the layout, so the spot doesn't jump in width, and
 * both are read out to screen readers.
 */
function AlternatingMarks({ first, second }: { first: ReactNode; second: ReactNode }) {
  const tick = useSyncExternalStore(subscribeSwap, () => swapTick)
  const showFirst = tick % 2 === 0
  const layer = 'col-start-1 row-start-1 flex min-w-0 items-center transition-opacity duration-300 motion-reduce:transition-none'
  return (
    <div className="grid min-w-0">
      <div className={`${layer} ${showFirst ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>{first}</div>
      <div className={`${layer} ${showFirst ? 'pointer-events-none opacity-0' : 'opacity-100'}`}>{second}</div>
    </div>
  )
}

const FOLLOWUP_LABEL: Record<CrmDealFollowupBadge['status'], string> = {
  follow_up: 'Follow-up',
  failed: 'Follow-up failed',
  request_cancelation: 'Cancel requested',
  completed: 'Waiting for approval',
}

const stampFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * In place of the owner's name: a pulsing green dot and the follow-up's state
 * (red, without the pulse, once it has failed). The owner and due time are in the tooltip.
 */
function FollowupMark({ followup, owner }: { followup: CrmDealFollowupBadge; owner: string | null }) {
  const failed = followup.status === 'failed'
  return (
    <p
      className={`flex min-w-0 items-center gap-2 text-caption font-semibold ${failed ? 'text-danger' : 'text-secondary-text'}`}
      title={`Due ${stampFormat.format(new Date(followup.dueAt))}${owner ? ` · Owner: ${owner}` : ''}`}
    >
      <span aria-hidden className="relative flex size-2 shrink-0">
        {!failed && <span className="absolute inset-0 animate-ping rounded-full bg-secondary opacity-60 motion-reduce:hidden" />}
        <span className={`relative size-2 rounded-full ${failed ? 'bg-danger' : 'bg-secondary'}`} />
      </span>
      <span className="truncate">{FOLLOWUP_LABEL[followup.status]}</span>
    </p>
  )
}

const PAYMENT_MARK: Record<NonNullable<CrmDeal['paymentStatus']>, { label: string; title: string; className: string }> = {
  paid: { label: 'Paid', title: 'Payments are up to date', className: 'bg-secondary-soft text-secondary-text' },
  pending: { label: 'Due soon', title: 'A payment is due within 7 days', className: 'bg-surface-hover text-ink-2' },
  due: { label: 'Due', title: 'A payment is overdue', className: 'bg-danger-soft text-danger' },
}

/**
 * The deal's payment status under the pipeline's rule: green paid, neutral due
 * soon, red due. In place of the owner's name, so the owner is in the tooltip.
 */
function PaymentMark({ status, owner }: { status: NonNullable<CrmDeal['paymentStatus']>; owner: string | null }) {
  const mark = PAYMENT_MARK[status]
  return (
    <span
      title={`${mark.title}${owner ? ` · Owner: ${owner}` : ' · No owner yet'}`}
      className={`inline-flex h-6 min-w-0 shrink-0 items-center gap-0.5 rounded-md px-1.5 text-caption font-semibold ${mark.className}`}
    >
      <IndianRupee size={12} strokeWidth={2.5} aria-hidden />
      {mark.label}
      <span className="sr-only">. {mark.title}.</span>
    </span>
  )
}

function ContactRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-label text-ink-2">
      <dt className="shrink-0 text-ink-3">
        {icon}
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="min-w-0 truncate">{children}</dd>
    </div>
  )
}

/**
 * A KanbanCard the board can drag. The whole card is the handle: pointer drags
 * start after a few pixels (so clicks on its buttons still work), and
 * Space/Enter on the focused card picks it up for keyboard moves.
 */
export function SortableKanbanCard({ disabled = false, ...props }: KanbanCardProps & { disabled?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.deal.id,
    disabled,
    // No slide from the old slot after a drop: the held card settles into the new one itself.
    animateLayoutChanges: () => false,
  })

  return (
    <li
      ref={setNodeRef}
      id={`deal-${props.deal.id}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`rounded-xl ${
        disabled ? '' : 'cursor-grab touch-manipulation'
      } ${isDragging ? 'opacity-40' : ''}`}
      {...attributes}
      {...listeners}
      aria-roledescription={props.deal.kind === 'company' ? 'Opportunity card' : 'Deal card'}
    >
      <KanbanCard {...props} />
    </li>
  )
}
