import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { Detail, Muted, Panel } from '@/components/DetailPanel'
import { Select } from '@/components/Select'
import { ApiError } from '@/lib/api'
import { formatDay, formatMoney } from '@/lib/payments'
import { assignProposal, proposalPeopleQuery, type Proposal, type ProposalLog } from '@/lib/proposals'
import { formatStamp } from '@/reports/lib/format'
import { StatusChip } from './StatusChip'

const SENTENCE: Record<ProposalLog['action'], (d: ProposalLog['details']) => string> = {
  created: () => 'created it',
  duplicated: (d) => `made it from ${d.from ?? 'another document'}`,
  edited: () => 'edited it',
  sent: (d) => `sent version ${d.versionNo}${d.total ? `, ${formatMoney(d.total)}` : ''}`,
  reopened: (d) => `reopened it after version ${d.versionNo} to make changes`,
  accepted: (d) => `marked version ${d.versionNo} accepted`,
  declined: (d) => `marked version ${d.versionNo} declined`,
  assigned: (d) => `assigned it to ${d.to ?? 'someone'}`,
  archived: () => 'archived it',
  restored: () => 'restored it',
}

/** A document's facts and history: who it's assigned to, its sent versions, and everything that happened to it. */
export function HistoryDrawer({
  proposal,
  open,
  onClose,
  isOwner,
  onChanged,
  onVersion,
}: {
  proposal: Proposal
  open: boolean
  onClose: () => void
  /** The Owner chooses who it's assigned to. */
  isOwner: boolean
  onChanged: (proposal: Proposal) => void
  onVersion: (versionNo: number) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const people = useQuery({ ...proposalPeopleQuery(), enabled: open && isOwner })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  async function assign(ownerId: string) {
    if (!ownerId || ownerId === proposal.owner?.id) return
    setSaving(true)
    setError(null)
    try {
      onChanged(await assignProposal(proposal.id, ownerId))
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status !== 500 ? cause.message : 'Couldn’t assign it. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const options = [
    ...(proposal.owner ? [] : [{ value: '', label: 'No one' }]),
    ...(people.data ?? []).map(({ id, fullName }) => ({ value: id, label: fullName })),
    // Someone who lost the menu stays shown until another is chosen.
    ...(proposal.owner && !people.data?.some(({ id }) => id === proposal.owner!.id)
      ? [{ value: proposal.owner.id, label: proposal.owner.fullName }]
      : []),
  ]

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      tabIndex={-1}
      className="app-drawer w-full max-w-sheet border-0 bg-surface p-0 text-ink shadow-dialog outline-none"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3.5">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-title font-semibold tracking-title">
            {proposal.code}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink">
            <X size={18} strokeWidth={1.9} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto bg-canvas px-4 py-4">
          <Panel title="Document">
            <Detail label="Status">
              <StatusChip status={proposal.archivedAt ? 'archived' : proposal.status} />
            </Detail>
            <Detail label="Customer">{proposal.document.buyer.name}</Detail>
            <Detail label="Valid until">{proposal.document.validUntil ? formatDay(proposal.document.validUntil) : <Muted>No date</Muted>}</Detail>
            <Detail label="Pipeline">{proposal.deal ? (proposal.deal.pipelineName ?? 'A deal') : <Muted>Not from a deal</Muted>}</Detail>
            <Detail label="Created by">{proposal.createdByName ?? <Muted>Someone who left</Muted>}</Detail>
            <Detail label="Assigned to">
              {isOwner ? (
                <Select aria-label="Assigned to" value={proposal.owner?.id ?? ''} options={options} onChange={(id) => void assign(id)} disabled={saving || people.isPending} />
              ) : (
                (proposal.owner?.fullName ?? <Muted>No one</Muted>)
              )}
              {error && <p role="alert" className="mt-1.5 text-caption text-danger">{error}</p>}
            </Detail>
          </Panel>
          <Panel title="History" plain className="mt-4">
            <ol className="divide-y divide-line">
              {proposal.logs.map((log) => (
                <li key={log.id} className="flex items-start gap-3 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-body text-ink">
                      <span className="font-medium">{log.actorName ?? 'Someone'}</span> {SENTENCE[log.action](log.details)}
                    </p>
                    <p className="text-caption text-ink-3 tabular-nums">{formatStamp(log.createdAt)}</p>
                  </div>
                  {log.action === 'sent' && log.details.versionNo && (
                    <Button
                      size="sm"
                      onClick={() => {
                        onVersion(log.details.versionNo!)
                        onClose()
                      }}
                    >
                      View
                    </Button>
                  )}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </dialog>
  )
}
