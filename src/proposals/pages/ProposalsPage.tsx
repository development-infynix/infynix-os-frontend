import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { FilePlus2, FileText, Search } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/Button'
import { EmptyState } from '@/components/EmptyState'
import { Loader } from '@/components/Loader'
import { Pagination } from '@/components/Pagination'
import { hasAccess } from '@/lib/access'
import { useSession } from '@/lib/auth'
import { formatDay, formatMoney } from '@/lib/payments'
import {
  KIND_LABEL,
  PROPOSALS_PAGE_SIZE,
  proposalsQuery,
  type ProposalListStatus,
  type ProposalSummary,
} from '@/lib/proposals'
import { NewDocumentDialog } from '../components/NewDocumentDialog'
import { ProposalFilterMenu, type ProposalFilters } from '../components/ProposalFilterMenu'
import { SearchProposalsDialog } from '../components/SearchProposalsDialog'
import { StatusChip } from '../components/StatusChip'


/** Every quote and proposal this person can see, newest first (backend docs/proposals-module.md). */
export function ProposalsPage() {
  const session = useSession()
  const canCreate = hasAccess(session, 'proposals.create')
  const navigate = useNavigate()
  const [searching, setSearching] = useState(false)
  const [filters, setFilters] = useState<ProposalFilters>({ status: '', kind: '' })
  const { status, kind } = filters
  const [creating, setCreating] = useState(false)
  // The page belongs to its filters: changing one starts again at 1.
  const filterKey = `${status}|${kind}`
  const [place, setPlace] = useState({ filterKey, page: 1 })
  const page = place.filterKey === filterKey ? place.page : 1

  const list = useQuery(proposalsQuery({ status: status || undefined, kind: kind || undefined }, page))
  const data = list.data
  const filtered = !!(status || kind)
  const busy = list.isFetching && list.isPlaceholderData
  const empty = !!data && !busy && data.total === 0

  return (
    <div className="flex w-full flex-1 flex-col sm:min-h-0">
      <h1 className="sr-only">Proposals & Quotes</h1>
      {/* The same bar as Reports: on phones New comes first, on the left. */}
      <div className="sticky top-header z-20 flex h-header shrink-0 items-center justify-end gap-2 border-b border-line bg-canvas/90 px-5 backdrop-blur-sm sm:static sm:h-14 sm:px-10">
        <Button
          variant="secondary"
          onClick={() => setSearching(true)}
          aria-haspopup="dialog"
          aria-label="Search quotes and proposals"
          title="Search quotes and proposals"
          className="w-9 px-0!"
        >
          <Search size={16} strokeWidth={2} className="shrink-0" aria-hidden />
        </Button>
        <ProposalFilterMenu value={filters} onChange={setFilters} />
        {canCreate && (
          <span className="order-first mr-auto shrink-0 sm:order-none sm:mr-0">
            <Button variant="primary" onClick={() => setCreating(true)} aria-haspopup="dialog" className="whitespace-nowrap">
              <FilePlus2 size={16} strokeWidth={2} className="shrink-0" aria-hidden />
              New document
            </Button>
          </span>
        )}
      </div>

      {/* Cards sit on the canvas. From tablets up they scroll between the bar and the pager. */}
      <div className="flex min-h-0 flex-1 flex-col px-5 pt-5 pb-28 sm:overflow-y-auto sm:overscroll-contain sm:px-10 sm:py-6">
        {list.isPending || busy ? (
          <div className="grid min-h-64 flex-1 place-items-center">
            <Loader label="Loading quotes and proposals" />
          </div>
        ) : list.isError ? (
          <div className="grid min-h-64 flex-1 place-items-center text-center">
            <div>
              <p className="text-body text-ink-2">Couldn’t load quotes and proposals.</p>
              <Button size="sm" className="mt-3" onClick={() => void list.refetch()}>
                Try again
              </Button>
            </div>
          </div>
        ) : empty ? (
          <EmptyState
            icon={FileText}
            title={filtered ? 'Nothing matches' : 'No quotes or proposals yet'}
            description={
              filtered
                ? 'No quote or proposal matches these filters.'
                : canCreate
                  ? 'Make one with New document, or from a deal in Pipeline.'
                  : 'The ones you’re assigned show here.'
            }
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {data!.items.map((item) => (
              <li key={item.id} className="flex min-w-0">
                <DocumentCard item={item} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {data && !busy && !empty && (
        <Pagination
          page={page}
          totalPages={Math.max(1, Math.ceil(data.total / PROPOSALS_PAGE_SIZE))}
          total={data.total}
          pageSize={PROPOSALS_PAGE_SIZE}
          onPageChange={(next) => setPlace({ filterKey, page: next })}
          busy={busy}
          noun="documents"
          summary={
            <p className="btn btn-secondary h-8 gap-2 px-2.5 text-label text-ink-2 tabular-nums hover:filter-none">
              <span>{filtered ? 'Filtered value' : 'Total value'}</span>
              <span aria-hidden className="h-3.5 w-px bg-line-strong" />
              <span className="font-semibold text-ink">{formatMoney(data.totalValue)}</span>
            </p>
          }
          className="fixed inset-x-0 bottom-0 z-20 border-t border-line-strong bg-surface/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-sm sm:static sm:z-auto sm:shrink-0 sm:bg-canvas/90 sm:px-10 sm:py-2.5"
        />
      )}
      <SearchProposalsDialog
        open={searching}
        onOpenChange={setSearching}
        onSelect={(item) => void navigate({ to: '/proposals/$id', params: { id: item.id } })}
      />
      <NewDocumentDialog open={creating} onOpenChange={setCreating} />
    </div>
  )
}

/** One document, in the same design as the rule cards on Payments › Rules. The whole card opens it. */
function DocumentCard({ item }: { item: ProposalSummary }) {
  return (
    <Link
      to="/proposals/$id"
      params={{ id: item.id }}
      aria-label={`Open ${KIND_LABEL[item.kind].toLowerCase()} ${item.code}, ${item.title}`}
      className="card-3d flex min-h-44 w-full flex-col gap-4 rounded-xl p-5 text-left"
    >
      <span className="flex items-start gap-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-ink" title={item.title}>
            {item.title}
          </span>
          <span className="block truncate text-caption text-ink-3">{item.buyerName}</span>
        </span>
        <span className="shrink-0">
          <StatusChip status={shown(item)} />
        </span>
      </span>
      <span className="block">
        <span className="block text-caption font-medium text-ink-3">Total</span>
        <span className="block truncate text-display-sm font-semibold tracking-display text-ink tabular-nums">
          {formatMoney(item.valueTotal)}
        </span>
        <span className="mt-0.5 block text-caption text-ink-3 tabular-nums">
          {KIND_LABEL[item.kind]} · {item.code}
        </span>
      </span>
      <span className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-3 text-caption tabular-nums">
        <span className="min-w-0">
          <span className="block text-ink-3">Assigned to</span>
          <span className="block truncate font-medium text-ink">{item.ownerName ?? 'No one'}</span>
        </span>
        <span className="min-w-0 text-right">
          <span className="block text-ink-3">Valid until</span>
          <span className="block truncate font-medium text-ink">{item.validUntil ? formatDay(item.validUntil) : 'Not set'}</span>
        </span>
      </span>
    </Link>
  )
}

const shown = (item: ProposalSummary): ProposalListStatus => (item.archivedAt ? 'archived' : item.status)
