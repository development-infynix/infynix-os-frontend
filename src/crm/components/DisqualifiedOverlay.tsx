import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, ChevronDown, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { AlertDialog } from '@/components/Alert'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/auth'
import { hasAccess } from '@/lib/access'
import { CRM_KEY, crmPipelinesQuery, dealNoun, deleteCrmDeal, setCrmDealStatus } from '@/lib/crm'
import { mayChoose } from '@/lib/dealStatus'
import type { CrmDeal } from '../types'

/** Keys inside the overlay mustn't reach the card's drag listeners. */
const keepKeys = (event: ReactKeyboardEvent) => event.stopPropagation()

/**
 * Over a Disqualified card (backend docs/crm-statuses.md §7):
 * the card is muted and can't be opened or dragged; the only control is
 * **Disqualified ▾**. Its menu offers Reopen (with the pipeline's Reopen
 * toggle; the Owner always), which asks for an optional reason and makes the
 * deal Reopened, and Delete (with the role's Delete deals permission).
 */
export function DisqualifiedOverlay({ deal }: { deal: CrmDeal }) {
  const queryClient = useQueryClient()
  const session = useSession()
  const pipelines = useQuery(crmPipelinesQuery())
  const pipeline = pipelines.data?.find((p) => p.id === deal.pipelineId)
  const canReopen = mayChoose('reopen', pipeline, session.user.role === 'owner')
  // Deleting follows the role's Delete deals permission, as on the card menu.
  const canDelete = hasAccess(session, 'crm.delete')
  const [deleting, setDeleting] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  /** Where the menu opens, under the button. It's drawn outside the card so the card below can't cover it. */
  const [menuAt, setMenuAt] = useState<{ left: number; top: number } | null>(null)
  /** Set when Reopen failed: the dialog's own close after confirming is skipped, so the message stays. */
  const failed = useRef(false)

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (!ref.current?.contains(target) && !menuRef.current?.contains(target)) setMenuOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    // It stays where it opened, so close it when the board or a column scrolls.
    const onScroll = () => setMenuOpen(false)
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [menuOpen])

  return (
    <div
      // Covers the card: clicks and drags stop here.
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={keepKeys}
      className="absolute inset-0 grid place-items-center rounded-xl bg-canvas/75 backdrop-blur-[1.5px]"
    >
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            const width = 224
            setMenuAt({
              left: Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8)),
              top: rect.bottom + 4,
            })
            setMenuOpen((open) => !open)
          }}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className="btn btn-secondary h-8 gap-1.5 px-3 text-label font-semibold text-danger"
        >
          <Ban size={14} strokeWidth={2.5} aria-hidden />
          Disqualified
          <ChevronDown
            size={14}
            strokeWidth={2}
            aria-hidden
            className={`transition-transform duration-press ${menuOpen ? 'rotate-180' : ''}`}
          />
        </button>
        {menuOpen &&
          menuAt &&
          createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ left: menuAt.left, top: menuAt.top }}
            className="fixed z-50 w-56 overflow-hidden rounded-lg bg-surface py-1 text-left shadow-dialog"
          >
            {canReopen && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  setReason('')
                  setProblem(null)
                  setConfirming(true)
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-body text-ink-2 hover:bg-surface-hover hover:text-ink"
              >
                <RotateCcw size={14} strokeWidth={2} aria-hidden />
                Reopen
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  setDeleting(true)
                }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-body text-danger hover:bg-danger-soft ${
                  canReopen ? 'border-t border-line' : ''
                }`}
              >
                <Trash2 size={14} strokeWidth={2} aria-hidden />
                Delete
              </button>
            )}
            {!canReopen && !canDelete && (
              <p className="px-3 py-2 text-caption text-ink-3">Only the owner can reopen this deal.</p>
            )}
          </div>,
          document.body,
        )}
      </div>
      <AlertDialog
        open={confirming}
        onOpenChange={(next) => {
          if (!next && failed.current) {
            failed.current = false
            return
          }
          setConfirming(next)
        }}
        icon={null}
        width="compact"
        title={`Reopen ${deal.name}?`}
        description={
          <div className="flex flex-col gap-2 text-left">
            <span>It comes back as Reopened and can be worked on again.</span>
            <textarea
              id={`reopen-${deal.id}`}
              rows={2}
              maxLength={500}
              aria-label="Why reopen it (optional)"
              placeholder="Why reopen it? (optional)"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="field-input mt-1 h-auto min-h-20 w-full resize-y py-2 leading-6"
            />
            {problem && <span className="text-caption text-danger">{problem}</span>}
          </div>
        }
        confirmLabel="Reopen"
        pendingLabel="Reopening…"
        onConfirm={async () => {
          setProblem(null)
          try {
            await setCrmDealStatus(deal.id, 'reopen', reason.trim() || undefined)
            await queryClient.invalidateQueries({ queryKey: CRM_KEY })
          } catch (caught) {
            failed.current = true
            setProblem(caught instanceof ApiError && caught.status !== 500 ? caught.message : 'Couldn’t reopen the deal.')
          }
        }}
      />
      <AlertDialog
        open={deleting}
        onOpenChange={setDeleting}
        tone="danger"
        icon={null}
        width="compact"
        title={`Delete ${deal.name}?`}
        description={`The ${dealNoun(deal.kind, { lower: true })} will be removed from ${pipeline?.name ?? 'this pipeline'}. The ${
          deal.kind === 'company' ? 'company stays in Companies' : 'client stays in your directory'
        }. This can’t be undone.`}
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        onConfirm={async () => {
          try {
            await deleteCrmDeal(deal.id)
          } finally {
            await queryClient.invalidateQueries({ queryKey: CRM_KEY })
          }
        }}
      />
    </div>
  )
}
