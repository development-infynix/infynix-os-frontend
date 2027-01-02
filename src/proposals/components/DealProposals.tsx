import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/Button'
import { Panel } from '@/components/DetailPanel'
import { hasAccess } from '@/lib/access'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/auth'
import { formatMoney } from '@/lib/payments'
import { createProposal, dealProposalsQuery, KIND_LABEL, PROPOSALS_KEY, type ProposalKind } from '@/lib/proposals'
import { StatusChip } from './StatusChip'

/** A deal's quotes and proposals in its drawer, and starting one for its customer. */
export function DealProposals({ dealId }: { dealId: string }) {
  const session = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const list = useQuery({ ...dealProposalsQuery(dealId), enabled: hasAccess(session, 'proposals') })
  const [busy, setBusy] = useState<ProposalKind | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!hasAccess(session, 'proposals')) return null

  async function start(kind: ProposalKind) {
    setBusy(kind)
    setError(null)
    try {
      const { id } = await createProposal({ kind, dealId })
      void queryClient.invalidateQueries({ queryKey: [...PROPOSALS_KEY, 'list'] })
      await navigate({ to: '/proposals/$id', params: { id } })
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status !== 500 ? cause.message : 'Couldn’t create it. Try again.')
      setBusy(null)
    }
  }

  return (
    <Panel title="Quotes and proposals" plain className="mt-4">
      {list.data?.length ? (
        <ul className="divide-y divide-line">
          {list.data.map((item) => (
            <li key={item.id}>
              <Link to="/proposals/$id" params={{ id: item.id }} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-surface-hover">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-ink">{item.title}</span>
                  <span className="block text-caption text-ink-3 tabular-nums">
                    {item.code} · {KIND_LABEL[item.kind]} · {formatMoney(item.valueTotal)}
                  </span>
                </span>
                <StatusChip status={item.archivedAt ? 'archived' : item.status} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-3.5 py-3 text-label text-ink-3">
          {list.isPending ? 'Loading…' : list.isError ? 'Couldn’t load them.' : 'None yet.'}
        </p>
      )}
      {hasAccess(session, 'proposals.create') && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-3.5 py-2.5">
          {(['quote', 'proposal'] as const).map((kind) => (
            <Button key={kind} size="sm" loading={busy === kind} disabled={busy !== null} onClick={() => void start(kind)}>
              {busy !== kind && <Plus size={15} strokeWidth={2.2} aria-hidden />}
              New {kind}
            </Button>
          ))}
          {error && <p role="alert" className="w-full text-caption text-danger">{error}</p>}
        </div>
      )}
    </Panel>
  )
}
