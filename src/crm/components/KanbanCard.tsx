import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Ban, Check, ChevronsRight, Clock, IndianRupee, Mail, Phone, RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import { memo, type KeyboardEvent, type ReactNode } from 'react'
import { Tooltip } from '@/components/Tooltip'
import { DEAL_STATUS, isClosed, shownStatus } from '@/lib/dealStatus'
import type { CrmDeal } from '../types'
import { DisqualifiedOverlay } from './DisqualifiedOverlay'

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
      className={`card-3d relative rounded-xl p-4 ${overlay ? 'rotate-[1.5deg] cursor-grabbing shadow-dialog' : ''} ${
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
        {/* Bottom left: with a payment rule on the pipeline, the payment status (dues come first); otherwise the deal status. */}
        {deal.paymentStatus ? (
          <PaymentMark status={deal.paymentStatus} owner={deal.ownerName} />
        ) : (
          <StatusMark deal={deal} />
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
      {deal.status === 'disqualified' && !overlay && <DisqualifiedOverlay deal={deal} />}
    </article>
  )
})

const stampFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

const TONE_TEXT = { good: 'text-secondary-text', bad: 'text-danger', neutral: 'text-ink-2', new: 'text-info', reopened: 'text-reopened' } as const
const TONE_DOT = { good: 'bg-secondary', bad: 'bg-danger', neutral: 'bg-ink-3', new: 'bg-info', reopened: 'bg-reopened' } as const
const SHAPE_ICON = { tick: Check, cross: X, ban: Ban, back: RotateCcw, clock: Clock } as const

/**
 * The deal's status (backend docs/crm-statuses.md): a dot
 * (pulsing while a follow-up is scheduled) or an icon, and a short label.
 * The tooltip (the app's, not the browser's) has the wording, the follow-up's time and the owner.
 */
function StatusMark({ deal }: { deal: CrmDeal }) {
  const shown = shownStatus(deal)
  const meta = DEAL_STATUS[shown]
  const Icon = meta.shape in SHAPE_ICON ? SHAPE_ICON[meta.shape as keyof typeof SHAPE_ICON] : null
  const due = deal.followup && !isClosed(deal.status) ? `Due ${stampFormat.format(new Date(deal.followup.dueAt))}` : null
  const owner = deal.ownerName ? `Owner: ${deal.ownerName}` : 'No owner yet'
  const title = [meta.help, due, owner].filter(Boolean).join(' · ')
  return (
    <Tooltip content={<MarkTip heading={meta.label} lines={[meta.help, due, owner]} />}>
    <p className={`flex min-w-0 items-center gap-2 text-caption font-semibold ${TONE_TEXT[meta.tone]}`}>
      {Icon ? (
        <Icon size={13} strokeWidth={2.5} aria-hidden className="shrink-0" />
      ) : (
        <span aria-hidden className="relative flex size-2 shrink-0">
          {meta.shape === 'pulse' && (
            <span className="absolute inset-0 animate-ping rounded-full bg-secondary opacity-60 motion-reduce:hidden" />
          )}
          <span className={`relative size-2 rounded-full ${TONE_DOT[meta.tone]}`} />
        </span>
      )}
      <span className="truncate">{meta.label}</span>
      <span className="sr-only">. {title}.</span>
    </p>
    </Tooltip>
  )
}

/** A mark's tooltip: the label, then one fact per line. */
function MarkTip({ heading, lines }: { heading: string; lines: (string | null)[] }) {
  return (
    <>
      <p className="font-semibold text-ink">{heading}</p>
      {lines.filter((line): line is string => !!line && line !== heading).map((line) => (
        <p key={line}>{line}</p>
      ))}
    </>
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
    <Tooltip content={<MarkTip heading={mark.label} lines={[mark.title, owner ? `Owner: ${owner}` : 'No owner yet']} />}>
    <span
      className={`inline-flex h-6 min-w-0 shrink-0 items-center gap-0.5 rounded-md px-1.5 text-caption font-semibold ${mark.className}`}
    >
      <IndianRupee size={12} strokeWidth={2.5} aria-hidden />
      {mark.label}
      <span className="sr-only">. {mark.title}.</span>
    </span>
    </Tooltip>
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
  // A Disqualified card stays put under its overlay (crm-statuses.md §7).
  const locked = disabled || props.deal.status === 'disqualified'
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.deal.id,
    disabled: locked,
    // No slide from the old slot after a drop: the held card settles into the new one itself.
    animateLayoutChanges: () => false,
  })

  return (
    <li
      ref={setNodeRef}
      id={`deal-${props.deal.id}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`rounded-xl ${
        locked ? '' : 'cursor-grab touch-manipulation'
      } ${isDragging ? 'opacity-40' : ''}`}
      {...attributes}
      {...listeners}
      aria-roledescription={props.deal.kind === 'company' ? 'Opportunity card' : 'Deal card'}
    >
      <KanbanCard {...props} />
    </li>
  )
}
