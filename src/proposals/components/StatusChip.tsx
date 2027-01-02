import type { ProposalListStatus } from '@/lib/proposals'

export const PROPOSAL_STATUS: Record<ProposalListStatus, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-surface-hover text-ink-2' },
  sent: { label: 'Sent', className: 'bg-surface-hover text-info' },
  accepted: { label: 'Accepted', className: 'bg-secondary-soft text-secondary-text' },
  declined: { label: 'Declined', className: 'bg-danger-soft text-danger' },
  expired: { label: 'Expired', className: 'bg-danger-soft text-danger' },
  archived: { label: 'Archived', className: 'bg-surface-hover text-ink-3' },
}

export function StatusChip({ status }: { status: ProposalListStatus }) {
  const { label, className } = PROPOSAL_STATUS[status]
  return <span className={`inline-block rounded-md px-2 py-0.5 text-caption font-medium whitespace-nowrap ${className}`}>{label}</span>
}
