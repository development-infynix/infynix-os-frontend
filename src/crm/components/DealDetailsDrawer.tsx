import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, Check, ChevronDown, CopyPlus, ExternalLink, Pencil, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { AlertDialog } from '@/components/Alert'
import { Detail, Muted, Panel } from '@/components/DetailPanel'
import { showDetailValue } from '@/lib/detail-value'
import { shortWebsite, websiteHref } from '@/lib/companies'
import { ApiError } from '@/lib/api'
import { Button } from '@/components/Button'
import {
  CRM_KEY,
  crmAssignmentQuery,
  crmDealQuery,
  dealNoun,
  deleteCrmDeal,
  followupsAffected,
  followupsAlert,
  setCrmDealOwner,
  setCrmDealRemarks,
} from '@/lib/crm'
import type { CrmDeal, CrmStage } from '../types'
import { DealActiveFollowup, DealFollowupCreator } from './DealFollowupCreator'
import { DealHistory } from './DealHistory'
import type { TransferAction } from './DealTransferDrawer'

type Tab = 'details' | 'history'

interface DealDetailsDrawerProps {
  /** The deal to show (the card's copy, refreshed on open); `null` closes the drawer. */
  deal: CrmDeal | null
  pipelineName: string
  stages: CrmStage[]
  /** Owner and managers can pick the deal's owner here; others just see it. */
  canManage?: boolean
  /** With the Delete deals permission: a Delete button in the Details footer. */
  canDelete?: boolean
  /** With the move/add permission: a Transfer button in the Details footer. The page closes this drawer and opens the move/add drawer. */
  onTransfer?: (action: TransferAction) => void
  onClose: () => void
}

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * A deal in a right-side sheet (same shape as the client drawer): where it sits
 * in the pipeline, when it was added, its remarks and the client's fields.
 * History lists everything that happened to it (backend docs/crm-module.md Part 5).
 */
export function DealDetailsDrawer({
  deal,
  pipelineName,
  stages,
  canManage = false,
  canDelete = false,
  onTransfer,
  onClose,
}: DealDetailsDrawerProps) {
  const queryClient = useQueryClient()
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const tabsId = useId()
  const [tab, setTab] = useState<Tab>('details')

  const fresh = useQuery({ ...crmDealQuery(deal?.id ?? ''), placeholderData: deal ?? undefined })
  const gone = fresh.error instanceof ApiError && fresh.error.status === 404
  const shown = fresh.data ?? deal

  const open = !!deal
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      setTab('details')
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  const stageName = stages.find((stage) => stage.id === shown?.stageId)?.name
  // An opportunity's subject is a company (backend docs/crm-module.md Part 7).
  const isCompany = shown?.kind === 'company'
  const noun = dealNoun(shown?.kind)
  const entries = shown ? Object.entries(shown.customDetails ?? {}) : []

  const detailsTabId = `${tabsId}-details-tab`
  const historyTabId = `${tabsId}-history-tab`
  const panelId = `${tabsId}-panel`

  function onTabKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next: Tab =
      event.key === 'Home' ? 'details' : event.key === 'End' ? 'history' : tab === 'details' ? 'history' : 'details'
    setTab(next)
    document.getElementById(next === 'details' ? detailsTabId : historyTabId)?.focus()
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // A dialog opened inside this one (a confirmation) sends its own close/cancel up through React: ignore it.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
      }}
      onKeyDown={(event) => event.key === 'Escape' && event.stopPropagation()}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      tabIndex={-1}
      className="app-drawer w-full max-w-sheet border-0 bg-surface p-0 text-ink shadow-dialog outline-none"
    >
      {shown && (
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            {/* The name is in the Client panel below; it stays here only as the dialog's label. */}
            <h2 id={titleId} className="sr-only">
              {shown.name}
            </h2>
            <div
              role="tablist"
              aria-label={`${noun} sections`}
              onKeyDown={onTabKeyDown}
              className="flex w-fit gap-1 rounded-xl bg-canvas p-1.5 shadow-well"
            >
              <TabButton
                id={detailsTabId}
                controls={panelId}
                selected={tab === 'details'}
                onSelect={() => setTab('details')}
              >
                Details
              </TabButton>
              <TabButton
                id={historyTabId}
                controls={panelId}
                selected={tab === 'history'}
                onSelect={() => setTab('history')}
              >
                History
              </TabButton>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="ml-auto grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
            >
              <X size={18} strokeWidth={1.9} />
            </button>
          </div>

          <div
            id={panelId}
            role="tabpanel"
            aria-labelledby={tab === 'details' ? detailsTabId : historyTabId}
            className="flex-1 overflow-y-auto bg-canvas px-4 py-4"
          >
            {tab === 'details' ? (
              <>
                {gone && (
                  <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-3 py-2.5 text-label text-danger">
                    This {noun.toLowerCase()} is no longer in the pipeline.
                  </p>
                )}
                {/* A scheduled follow-up comes first: it's what to act on. */}
                {fresh.data && !gone && <DealActiveFollowup dealId={fresh.data.id} />}
                <Panel title={isCompany ? 'Company' : 'Client'}>
                  <Detail label="Name">{shown.name}</Detail>
                  {isCompany && (
                    <>
                      <Detail label="Contact person">{shown.contactName ?? <Muted>Not provided</Muted>}</Detail>
                      <Detail label="Contact phone">
                        {shown.phone ? <span>{shown.phone}</span> : <Muted>Not provided</Muted>}
                      </Detail>
                    </>
                  )}
                  {isCompany && (
                    <Detail label="Website">
                      {shown.website ? (
                        <a
                          href={websiteHref(shown.website)}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 break-all text-secondary-text hover:underline"
                        >
                          {shortWebsite(shown.website)}
                          <ExternalLink size={13} strokeWidth={2} aria-hidden />
                        </a>
                      ) : (
                        <Muted>Not provided</Muted>
                      )}
                    </Detail>
                  )}
                  <Detail label="Email">
                    {shown.email ? <span className="break-all">{shown.email}</span> : <Muted>Not provided</Muted>}
                  </Detail>
                  {!isCompany && (
                    <Detail label="Phone">
                      {shown.phone ? <span>{shown.phone}</span> : <Muted>Not provided</Muted>}
                    </Detail>
                  )}
                </Panel>
                <Panel title={noun} className="mt-4">
                  <Detail label="Stage">
                    {stageName ? (
                      <span className="rounded-md bg-surface-hover px-2 py-0.5 text-label font-medium text-ink-2">
                        {stageName}
                      </span>
                    ) : (
                      <Muted>Unknown stage</Muted>
                    )}
                  </Detail>
                  <Detail label="Pipeline">{pipelineName}</Detail>
                  <Detail label="Owner">
                    <OwnerPicker deal={shown} canManage={canManage && !gone} />
                  </Detail>
                  <Detail label="Added">
                    <span className="tabular-nums">{dateFormat.format(new Date(shown.addedAt))}</span>
                  </Detail>
                  {shown.copiedFrom && (
                    <Detail label="Copied from">
                      <span>{shown.copiedFrom.pipelineName}</span>
                    </Detail>
                  )}
                </Panel>
                {/* Wait for the fresh fetch: board cards don't carry remarks. */}
                {fresh.data && !gone && (
                  <DealRemarks
                    key={fresh.data.id}
                    dealId={fresh.data.id}
                    saved={fresh.data.remarks ?? null}
                    // Create follow-up is the remarks card's footer: what was said, then what's next.
                    footer={<DealFollowupCreator deal={fresh.data} pipelineName={pipelineName} />}
                  />
                )}
                <Panel title="Custom details" className="mt-4">
                  {entries.length ? (
                    entries.map(([key, value]) => (
                      <Detail key={key} label={key}>
                        {showDetailValue(value)}
                      </Detail>
                    ))
                  ) : (
                    <p className="px-3.5 py-4 text-label text-ink-3">
                      This {isCompany ? 'company' : 'client'} has no custom details.
                    </p>
                  )}
                </Panel>
              </>
            ) : (
              <DealHistory dealId={shown.id} />
            )}
          </div>

          {tab === 'details' && (canDelete || onTransfer) && !gone && (
            <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas/60 px-4 py-3">
              {onTransfer && <TransferButton onPick={onTransfer} />}
              {canDelete && (
                <Button size="sm" variant="secondary" className="text-danger" onClick={() => setConfirmingDelete(true)}>
                  <Trash2 size={15} strokeWidth={2} aria-hidden />
                  Delete {noun.toLowerCase()}
                </Button>
              )}
            </div>
          )}
          <AlertDialog
            open={confirmingDelete}
            onOpenChange={setConfirmingDelete}
            tone="danger"
            icon={null}
            width="compact"
            title={`Delete ${shown.name}?`}
            description={`The ${noun.toLowerCase()} will be removed from ${pipelineName}, with its history. The ${isCompany ? 'company stays in Companies' : 'client stays in your directory'}. This can’t be undone.`}
            confirmLabel="Delete"
            pendingLabel="Deleting…"
            onConfirm={async () => {
              try {
                await deleteCrmDeal(shown.id)
                onClose()
              } finally {
                await queryClient.invalidateQueries({ queryKey: CRM_KEY })
              }
            }}
          />
        </div>
      )}
    </dialog>
  )
}

/**
 * The deal's remarks as text, with a pen to edit them. Anyone who can see the
 * deal may change them; the replaced text goes into History.
 */
function DealRemarks({ dealId, saved, footer }: { dealId: string; saved: string | null; footer?: ReactNode }) {
  const queryClient = useQueryClient()
  const headingId = useId()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(saved ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = text.trim() !== (saved ?? '')

  function startEditing() {
    setText(saved ?? '')
    setError(null)
    setEditing(true)
  }

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await setCrmDealRemarks(dealId, text.trim() || null)
      await queryClient.invalidateQueries({ queryKey: [...CRM_KEY, 'deal', dealId] })
      setEditing(false)
    } catch (caught) {
      setError(caught instanceof ApiError && caught.status !== 500 ? caught.message : 'Couldn’t save the remarks.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby={headingId} className="mt-4 overflow-hidden rounded-xl bg-surface shadow-lift">
      <div className="flex items-center border-b border-line bg-canvas/50 py-1 pr-1.5 pl-3.5">
        <h3 id={headingId} className="flex-1 py-1 text-caption font-semibold text-ink-2">
          Remarks
        </h3>
        {!editing && (
          <button
            type="button"
            onClick={startEditing}
            aria-label={saved ? 'Edit remarks' : 'Add remarks'}
            title={saved ? 'Edit remarks' : 'Add remarks'}
            className="grid size-7 cursor-pointer place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
          >
            <Pencil size={14} strokeWidth={2} aria-hidden />
          </button>
        )}
      </div>
      {editing ? (
        <div className="p-3.5">
          <textarea
            rows={4}
            maxLength={2000}
            value={text}
            autoFocus
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              // Escape leaves editing without closing the drawer.
              if (event.key === 'Escape' && !saving) {
                event.preventDefault()
                event.stopPropagation()
                setEditing(false)
              }
            }}
            aria-label="Remarks"
            placeholder="Notes on this deal…"
            className="field-input h-auto min-h-24 resize-y py-2 leading-6"
          />
          <div className="mt-2.5 flex items-center justify-end gap-2">
            <p
              className={`mr-auto text-caption ${error ? 'text-danger' : 'text-ink-3'}`}
              role={error ? 'alert' : undefined}
            >
              {error ?? 'The current remarks are kept in History.'}
            </p>
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={() => void save()} loading={saving} disabled={!dirty}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      ) : saved ? (
        <p className="px-3.5 py-3 text-body leading-6 break-words whitespace-pre-wrap text-ink">{saved}</p>
      ) : (
        <p className="px-3.5 py-3 text-label text-ink-3">No remarks yet.</p>
      )}
      {footer}
    </section>
  )
}

/** Transfer in the footer: opens upward with Move to pipeline and Add to pipeline. */
function TransferButton({ onPick }: { onPick: (action: TransferAction) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Close the menu only, not the drawer.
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

  const options: { action: TransferAction; label: string; hint: string; icon: typeof CopyPlus }[] = [
    { action: 'move', label: 'Move to pipeline', hint: 'Same deal, keeps its history', icon: ArrowLeftRight },
    { action: 'copy', label: 'Add to pipeline', hint: 'A new deal with its own history', icon: CopyPlus },
  ]

  return (
    <div ref={ref} className="relative">
      <Button
        size="sm"
        variant="secondary"
        onClick={() => setOpen((next) => !next)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <ArrowLeftRight size={15} strokeWidth={2} aria-hidden />
        Transfer
        <ChevronDown
          size={14}
          strokeWidth={2}
          aria-hidden
          className={`text-ink-3 transition-transform duration-press ${open ? '' : 'rotate-180'}`}
        />
      </Button>
      {open && (
        <ul
          role="menu"
          aria-label="Transfer"
          className="absolute right-0 bottom-full z-30 mb-1.5 w-64 rounded-lg bg-surface py-1 shadow-dialog"
        >
          {options.map(({ action, label, hint, icon: Icon }) => (
            <li key={action} role="presentation">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onPick(action)
                }}
                className="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left hover:bg-surface-hover"
              >
                <Icon size={15} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-ink-3" />
                <span className="min-w-0">
                  <span className="block text-body text-ink">{label}</span>
                  <span className="block text-caption text-ink-3">{hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface TabButtonProps {
  id: string
  controls: string
  selected: boolean
  onSelect: () => void
  children: string
}

export function TabButton({ id, controls, selected, onSelect, children }: TabButtonProps) {
  return (
    <button
      type="button"
      id={id}
      role="tab"
      aria-selected={selected}
      aria-controls={controls}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      className={`flex h-8 min-w-[5.5rem] items-center justify-center rounded-lg px-3 text-label transition-colors ${
        selected ? 'btn btn-primary' : 'font-medium text-ink-2 hover:bg-surface-hover hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

/**
 * The deal's owner. People who can manage pick from those who can own deals
 * in this pipeline (or Unassigned); the pick is recorded as manual.
 */
function OwnerPicker({ deal, canManage }: { deal: CrmDeal; canManage: boolean }) {
  const queryClient = useQueryClient()
  const people = useQuery({ ...crmAssignmentQuery(deal.pipelineId), enabled: canManage })
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  /** F15: the deal has open follow-ups this change would move or cancel; waiting for a yes. */
  const [pending, setPending] = useState<{
    ownerId: string | null
    name: string
    count: number
    effect: 'move' | 'cancel'
  } | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Close the list only, not the drawer (the dialog's cancel is Escape's default action).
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

  if (!canManage) return deal.ownerName ? <span>{deal.ownerName}</span> : <Muted>Unassigned</Muted>

  const eligible = (people.data?.people ?? []).filter((person) => person.eligible)
  // Keep the current owner listed even if they can't receive new deals any more.
  const current =
    deal.ownerId && !eligible.some((p) => p.userId === deal.ownerId)
      ? [{ userId: deal.ownerId, fullName: deal.ownerName ?? 'Current owner' }]
      : []

  async function change(ownerId: string | null) {
    setSaving(true)
    setProblem(null)
    try {
      await setCrmDealOwner(deal.id, ownerId)
      await queryClient.invalidateQueries({ queryKey: CRM_KEY })
    } catch (caught) {
      const affected = followupsAffected(caught)
      if (affected) {
        const name = options.find((o) => o.userId === (ownerId ?? ''))?.fullName ?? 'the new owner'
        setPending({ ownerId, name, ...affected })
      } else {
        setProblem(caught instanceof ApiError && caught.status !== 500 ? caught.message : 'Couldn’t change the owner.')
      }
    } finally {
      setSaving(false)
    }
  }

  const options = [{ userId: '', fullName: 'Unassigned' }, ...current, ...eligible]
  const selected = options.find((o) => o.userId === (deal.ownerId ?? '')) ?? options[0]

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((next) => !next)}
        disabled={saving || people.isPending}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Deal owner: ${selected.fullName}`}
        className="btn btn-secondary flex h-9 w-full items-center justify-between px-3 text-body font-normal disabled:opacity-60"
      >
        <span className={`truncate ${deal.ownerId ? 'text-ink' : 'text-ink-3'}`}>
          {saving ? 'Saving…' : selected.fullName}
        </span>
        <ChevronDown
          size={15}
          strokeWidth={2}
          aria-hidden
          className={`shrink-0 text-ink-3 transition-transform duration-press ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Deal owner"
          className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg bg-surface py-1 shadow-dialog"
        >
          {options.map((person) => {
            const isSelected = person.userId === (deal.ownerId ?? '')
            return (
              <li key={person.userId || 'none'} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setOpen(false)
                    if (!isSelected) void change(person.userId || null)
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-body ${
                    isSelected
                      ? 'bg-secondary-soft font-medium text-secondary-text'
                      : 'text-ink-2 hover:bg-surface-hover hover:text-ink'
                  }`}
                >
                  <span className="flex-1 truncate">{person.fullName}</span>
                  {isSelected && <Check size={14} strokeWidth={2} aria-hidden />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {problem && <p className="mt-1 text-caption text-danger">{problem}</p>}
      <AlertDialog
        open={pending !== null}
        onOpenChange={(next) => !next && setPending(null)}
        tone={pending?.effect === 'cancel' ? 'danger' : undefined}
        icon={null}
        width="compact"
        title={pending?.effect === 'cancel' ? 'Unassign this deal?' : `Reassign to ${pending?.name}?`}
        description={pending ? followupsAlert(pending.count, pending.effect, 'This deal has', pending.name) : ''}
        confirmLabel={pending?.effect === 'cancel' ? 'Unassign' : 'Reassign'}
        pendingLabel="Saving…"
        onConfirm={async () => {
          if (!pending) return
          try {
            await setCrmDealOwner(deal.id, pending.ownerId, true)
          } catch (caught) {
            setProblem(
              caught instanceof ApiError && caught.status !== 500 ? caught.message : 'Couldn’t change the owner.',
            )
          }
          setPending(null)
          await queryClient.invalidateQueries({ queryKey: CRM_KEY })
        }}
      />
    </div>
  )
}
