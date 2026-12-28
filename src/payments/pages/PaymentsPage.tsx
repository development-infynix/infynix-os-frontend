import { useQuery } from '@tanstack/react-query'
import { IndianRupee, Search, X } from 'lucide-react'
import { useId, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Button } from '@/components/Button'
import { Loader } from '@/components/Loader'
import { Pagination } from '@/components/Pagination'
import { Select } from '@/components/Select'
import { TabButton } from '@/clients/components/DirectoryTools'
import { hasAccess } from '@/lib/access'
import { useSession } from '@/lib/auth'
import {
  describeSchedule,
  formatDay,
  formatMoney,
  METHOD_LABEL,
  PAYMENTS_PAGE_SIZE,
  paymentLedgerQuery,
  paymentRulesQuery,
  type LedgerFilters,
  type Payment,
} from '@/lib/payments'
import { PaymentDateMenu } from '../components/PaymentDateMenu'
import { PaymentDetailsDrawer } from '../components/PaymentDetailsDrawer'
import { PaymentFilterMenu } from '../components/PaymentFilterMenu'
import { PaymentsEmpty } from '../components/PaymentsEmpty'
import { SearchPaymentsDialog } from '../components/SearchPaymentsDialog'

type Tab = 'ledger' | 'rules'

/** The panel shared by both tabs: surface, rounding and shadow belong to the table, and come off when empty. */
const panelClass = (empty: boolean) =>
  `mt-4 flex flex-col sm:min-h-72 sm:flex-1 ${
    empty ? 'min-h-[60vh]' : 'min-h-[70vh] sm:overflow-hidden sm:rounded-xl sm:bg-surface sm:shadow-lift'
  }`

const TH = 'px-4 py-2.5 font-medium'

/**
 * Payments (backend docs/payments-plan.md §7), laid out like Clients and
 * Companies: the tab switch on the left and icon tools on the right; one
 * panel with the table on tablet and up, cards on phones; View opens the
 * payment's drawer. Ledger is every payment this person can see; Rules is
 * what each pipeline is paid by (set in Pipeline › Actions › Payment actions).
 */
export function PaymentsPage() {
  const session = useSession()
  const canVoid = hasAccess(session, 'payments.void')
  const tabsId = useId()
  const [tab, setTab] = useState<Tab>('ledger')
  const ledgerTabId = `${tabsId}-ledger-tab`
  const rulesTabId = `${tabsId}-rules-tab`
  const ledgerPanelId = `${tabsId}-ledger-panel`
  const rulesPanelId = `${tabsId}-rules-panel`

  const [filters, setFilters] = useState<LedgerFilters>({})
  const [page, setPage] = useState(1)
  const ledger = useQuery(paymentLedgerQuery(filters, page))
  const data = ledger.data
  const filtered = Object.values(filters).some(Boolean)
  // A filter, date or page change keeps the old rows as placeholder: show the loader until the new ones land (as Clients).
  const busy = ledger.isFetching && ledger.isPlaceholderData

  const [ruleStatus, setRuleStatus] = useState<'active' | 'archived'>('active')
  const [searching, setSearching] = useState(false)
  const [viewing, setViewing] = useState<Payment | null>(null)

  function changeFilters(next: LedgerFilters) {
    setFilters(next)
    setPage(1)
  }

  function onTabKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next: Tab = event.key === 'Home' ? 'ledger' : event.key === 'End' ? 'rules' : tab === 'ledger' ? 'rules' : 'ledger'
    setTab(next)
    document.getElementById(next === 'ledger' ? ledgerTabId : rulesTabId)?.focus()
  }

  const nothingYet = !!data && data.total === 0 && !filtered

  return (
    <div className="flex w-full flex-col px-5 pb-32 sm:min-h-0 sm:flex-1 sm:px-10 sm:py-10">
      <h1 className="sr-only">Payments</h1>
      <div className="sticky top-header z-20 -mx-5 flex h-header items-center justify-between gap-2 border-b border-line bg-canvas/90 px-5 backdrop-blur-sm sm:static sm:mx-0 sm:h-auto sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div
          role="tablist"
          aria-label="Payment sections"
          onKeyDown={onTabKeyDown}
          className="flex shrink-0 gap-1 rounded-xl bg-canvas p-1.5 shadow-well"
        >
          <TabButton id={ledgerTabId} controls={ledgerPanelId} selected={tab === 'ledger'} onSelect={() => setTab('ledger')}>
            Ledger
          </TabButton>
          <TabButton id={rulesTabId} controls={rulesPanelId} selected={tab === 'rules'} onSelect={() => setTab('rules')}>
            Rules
          </TabButton>
        </div>
        <div className="flex items-center gap-2">
          {tab === 'ledger' ? (
            !nothingYet &&
            data && (
              <>
                <Button
                  variant="secondary"
                  onClick={() => setSearching(true)}
                  aria-haspopup="dialog"
                  aria-label="Search payments"
                  title="Search payments"
                  className="w-9 px-0!"
                >
                  <Search size={16} strokeWidth={2} className="shrink-0" aria-hidden />
                </Button>
                <PaymentDateMenu
                  value={filters.from ?? null}
                  onChange={(day) => changeFilters({ ...filters, from: day ?? undefined, to: day ?? undefined })}
                />
                <PaymentFilterMenu value={filters} onChange={changeFilters} />
              </>
            )
          ) : (
            <Select
              aria-label="Rules shown"
              value={ruleStatus}
              onChange={setRuleStatus}
              className="w-32"
              options={[
                { value: 'active', label: 'In use' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
          )}
        </div>
      </div>

      {tab === 'ledger' ? (
        <div
          id={ledgerPanelId}
          role="tabpanel"
          aria-labelledby={ledgerTabId}
          className={panelClass(!ledger.isPending && !busy && !ledger.isError && data?.total === 0)}
        >
          {ledger.isPending || busy ? (
            <div className="grid flex-1 place-items-center">
              <Loader label="Loading payments" />
            </div>
          ) : ledger.isError ? (
            <div className="grid flex-1 place-items-center px-4 text-center">
              <div>
                <p className="text-body text-ink-2">Couldn’t load payments.</p>
                <Button size="sm" variant="secondary" className="mt-3" onClick={() => void ledger.refetch()}>
                  Try again
                </Button>
              </div>
            </div>
          ) : data!.total === 0 ? (
            filtered ? (
              <PaymentsEmpty title="No payments match" description="No payment matches these filters. Clear them to see every payment." />
            ) : (
              <PaymentsEmpty />
            )
          ) : (
            <>
              {filtered && (
                <div className="mb-3 flex items-center gap-2 text-label text-ink-2 sm:mb-0 sm:border-b sm:border-line sm:bg-canvas/40 sm:px-4 sm:py-2">
                  <span className="min-w-0 flex-1 truncate">Showing filtered payments</span>
                  <button
                    type="button"
                    onClick={() => changeFilters({})}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-secondary-text hover:bg-surface-hover"
                  >
                    <X size={14} strokeWidth={2} aria-hidden />
                    Clear filters
                  </button>
                </div>
              )}

              {/* Phones: one card per payment. */}
              <ul aria-busy={busy} className="flex flex-col gap-3 pb-20 sm:hidden">
                {data!.items.map((payment) => {
                  const voided = Boolean(payment.voidedAt)
                  return (
                    <li key={payment.id} className="rounded-xl bg-surface p-4 shadow-lift">
                      <div className="flex items-start gap-3">
                        <PaymentTile />
                        <div className={`min-w-0 flex-1 ${voided ? 'opacity-60' : ''}`}>
                          <p className={`truncate font-medium text-ink ${voided ? 'line-through' : ''}`}>
                            {payment.subjectName}
                          </p>
                          <p className="truncate text-caption text-ink-3">{titleOf(payment)}</p>
                        </div>
                        <Amount payment={payment} />
                      </div>
                      <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
                        <span className="text-caption text-ink-3 tabular-nums">
                          {voided ? 'Voided' : `${formatDay(payment.paidOn)} · ${METHOD_LABEL[payment.method]}`}
                        </span>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="ml-auto"
                          onClick={() => setViewing(payment)}
                          aria-haspopup="dialog"
                          aria-label={`View payment from ${payment.subjectName}`}
                        >
                          View
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>

              {/* Tablet and up: rows scroll inside the panel; the header stays pinned. */}
              <div aria-busy={busy} className="hidden min-h-0 flex-1 overflow-y-auto overscroll-contain sm:block">
                <table className="w-full table-fixed text-left text-body">
                  <thead className="sticky top-0 z-10 bg-surface text-caption font-medium text-ink-3">
                    <tr className="bg-canvas/60 shadow-[inset_0_-1px_0_var(--line-strong)]">
                      <th scope="col" className={`w-[24%] ${TH}`}>Client / company</th>
                      <th scope="col" className={`w-[26%] ${TH}`}>For</th>
                      <th scope="col" className={`w-[14%] ${TH} whitespace-nowrap`}>Paid on</th>
                      <th scope="col" className={`w-[14%] ${TH}`}>Method</th>
                      <th scope="col" className={`w-[12%] ${TH} text-right`}>Amount</th>
                      <th scope="col" className={`w-24 ${TH} text-right whitespace-nowrap`}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data!.items.map((payment) => {
                      const voided = Boolean(payment.voidedAt)
                      return (
                        <tr key={payment.id} className="border-b border-line">
                          <td className="max-w-0 px-4 py-3">
                            <p className={`truncate font-medium ${voided ? 'text-ink-3 line-through' : 'text-ink'}`}>
                              {payment.subjectName}
                            </p>
                          </td>
                          <td className="max-w-0 px-4 py-3">
                            <p className={`truncate ${voided ? 'text-ink-3 line-through' : 'text-ink-2'}`} title={titleOf(payment)}>
                              {titleOf(payment)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-label whitespace-nowrap text-ink-2 tabular-nums">
                            {formatDay(payment.paidOn)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-ink-2">
                            {voided ? <span className="text-label font-medium text-danger">Voided</span> : METHOD_LABEL[payment.method]}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Amount payment={payment} />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setViewing(payment)}
                              aria-haspopup="dialog"
                              aria-label={`View payment from ${payment.subjectName}`}
                            >
                              View
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={page}
                totalPages={Math.max(1, Math.ceil(data!.total / PAYMENTS_PAGE_SIZE))}
                total={data!.total}
                pageSize={PAYMENTS_PAGE_SIZE}
                onPageChange={setPage}
                busy={busy}
                noun={data!.total === 1 ? 'payment' : 'payments'}
                summary={
                  // The total received (voided payments left out) where the range chip would be.
                  <p
                    className="btn btn-secondary h-8 gap-2 px-2.5 text-label text-ink-2 tabular-nums hover:filter-none"
                    title={filtered ? 'Total received, for the filters on' : 'Total received'}
                  >
                    <span>{filtered ? 'Filtered total' : 'Total revenue'}</span>
                    <span aria-hidden className="h-3.5 w-px bg-line-strong" />
                    <span className="font-semibold text-ink">{formatMoney(data!.totalAmount)}</span>
                  </p>
                }
                className="fixed inset-x-0 bottom-0 z-20 border-t border-line-strong bg-surface/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-sm sm:static sm:z-auto sm:shrink-0 sm:bg-canvas/60 sm:py-2.5 sm:backdrop-blur-none"
              />
            </>
          )}
        </div>
      ) : (
        <RulesPanel id={rulesPanelId} labelledBy={rulesTabId} status={ruleStatus} />
      )}

      <SearchPaymentsDialog open={searching} onOpenChange={setSearching} onSelect={setViewing} />
      <PaymentDetailsDrawer payment={viewing} canVoid={canVoid} onClose={() => setViewing(null)} />
    </div>
  )
}

const titleOf = (payment: Payment) =>
  payment.cycleNo !== null && payment.cycleCount !== null && payment.cycleCount > 1
    ? `${payment.title} · ${payment.cycleNo} of ${payment.cycleCount}`
    : payment.title

function Amount({ payment }: { payment: Payment }) {
  const voided = Boolean(payment.voidedAt)
  return (
    <span className={`shrink-0 font-semibold tabular-nums ${voided ? 'text-ink-3 line-through' : 'text-ink'}`}>
      {formatMoney(payment.amount)}
    </span>
  )
}

/** The phone cards' tile, as Clients' contact tile. */
function PaymentTile() {
  return (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary-soft text-secondary-text">
      <IndianRupee size={16} strokeWidth={1.9} />
    </span>
  )
}

/** The Rules tab: the same panel, table and phone cards as the ledger. */
function RulesPanel({ id, labelledBy, status }: { id: string; labelledBy: string; status: 'active' | 'archived' }) {
  const rules = useQuery(paymentRulesQuery(status))
  const empty = !rules.data || rules.data.length === 0
  return (
    <div id={id} role="tabpanel" aria-labelledby={labelledBy} className={panelClass(empty)}>
      {rules.isPending ? (
        <div className="grid flex-1 place-items-center">
          <Loader label="Loading rules" />
        </div>
      ) : rules.isError ? (
        <div className="grid flex-1 place-items-center px-4 text-center">
          <div>
            <p className="text-body text-ink-2">Couldn’t load the rules.</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => void rules.refetch()}>
              Try again
            </Button>
          </div>
        </div>
      ) : rules.data.length === 0 ? (
        <PaymentsEmpty
          title={status === 'active' ? 'No payment rules yet' : 'No archived rules'}
          description={
            status === 'active'
              ? 'Set one in Pipeline › Actions › Payment actions. Without a rule, payments are recorded by hand.'
              : 'Rules you remove or replace show here.'
          }
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3 pb-20 sm:hidden">
            {rules.data.map((rule) => (
              <li key={rule.id} className="rounded-xl bg-surface p-4 shadow-lift">
                <div className="flex items-start gap-3">
                  <PaymentTile />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{rule.title}</p>
                    <p className="truncate text-caption text-ink-3">{rule.pipelineName}</p>
                  </div>
                  <span className="shrink-0 font-semibold text-ink tabular-nums">{formatMoney(rule.amount)}</span>
                </div>
                <p className="mt-3 border-t border-line pt-3 text-caption text-ink-3 tabular-nums">
                  {describeSchedule(rule)} · {formatMoney(rule.totalReceived)} received
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden min-h-0 flex-1 overflow-y-auto overscroll-contain sm:block">
            <table className="w-full table-fixed text-left text-body">
              <thead className="sticky top-0 z-10 bg-surface text-caption font-medium text-ink-3">
                <tr className="bg-canvas/60 shadow-[inset_0_-1px_0_var(--line-strong)]">
                  <th scope="col" className={`w-[20%] ${TH}`}>Pipeline</th>
                  <th scope="col" className={`w-[22%] ${TH}`}>For</th>
                  <th scope="col" className={`w-[12%] ${TH} text-right`}>Amount</th>
                  <th scope="col" className={`w-[16%] ${TH}`}>Schedule</th>
                  <th scope="col" className={`w-[14%] ${TH}`}>Due dates</th>
                  <th scope="col" className={`w-[16%] ${TH} text-right`}>Received</th>
                </tr>
              </thead>
              <tbody>
                {rules.data.map((rule) => (
                  <tr key={rule.id} className="border-b border-line">
                    <td className="max-w-0 px-4 py-3">
                      <p className="truncate font-medium text-ink">{rule.pipelineName}</p>
                    </td>
                    <td className="max-w-0 px-4 py-3">
                      <p className="truncate text-ink-2">{rule.title}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-ink tabular-nums">
                      {formatMoney(rule.amount)}
                    </td>
                    <td className="px-4 py-3 text-label whitespace-nowrap text-ink-2 tabular-nums">{describeSchedule(rule)}</td>
                    <td className="px-4 py-3 text-label whitespace-nowrap text-ink-2 tabular-nums">
                      {rule.anchor === 'pipeline' ? `From ${formatDay(rule.startDate)}` : 'From joining'}
                    </td>
                    <td className="px-4 py-3 text-right text-label whitespace-nowrap text-ink-2 tabular-nums">
                      {formatMoney(rule.totalReceived)}
                      <span className="text-ink-3"> · {rule.paymentCount}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
