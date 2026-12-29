import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { Building2, Check, Search, Trash2 } from 'lucide-react'
import { useEffect, useId, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { MdKeyboardDoubleArrowRight } from 'react-icons/md'
import { AlertDialog } from '@/components/Alert'
import { Button } from '@/components/Button'
import { IllustrationButton } from '@/components/IllustrationButton'
import { Loader } from '@/components/Loader'
import { Pagination } from '@/components/Pagination'
import { ClientCrmModal } from '@/clients/components/ClientCrmModal'
import { ClientImportModal } from '@/clients/components/ClientImportModal'
import { ClientImportsPanel } from '@/clients/components/ClientImportsPanel'
import { ClientSelectionMenu } from '@/clients/components/ClientSelectionMenu'
import { AddClientMenu, ImportFilterMenu, TabButton } from '@/clients/components/DirectoryTools'
import { COMPANY_IMPORTS, COMPANY_IMPORTS_KEY } from '@/lib/imports'
import { hasAccess } from '@/lib/access'
import { useSession } from '@/lib/auth'
import {
  COMPANIES_KEY,
  companiesPageQuery,
  companyQuery,
  removeCompaniesInChunks,
  removeCompany,
  websiteLabel,
  type Company,
} from '@/lib/companies'
import { CRM_KEY } from '@/lib/crm'
import { AddCompanyDialog } from '../components/AddCompanyDialog'
import { CompanyDetailsDrawer } from '../components/CompanyDetailsDrawer'
import { SearchCompaniesDialog } from '../components/SearchCompaniesDialog'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const addedOn = (iso: string) => dateFormat.format(new Date(iso))

const route = getRouteApi('/_authed/companies')
const TAB_STORAGE_KEY = 'infynix-companies-tab'

type Tab = 'companies' | 'imports'

/**
 * Companies (backend docs/pipeline-module.md Part 7): the businesses the company
 * sells to. Their opportunities live in Companies pipelines.
 */
export function CompaniesPage() {
  const page = route.useSearch({ select: (s) => s.page ?? 1 })
  const q = route.useSearch({ select: (s) => s.q ?? '' })
  const importFilter = route.useSearch({ select: (s) => s.importId ?? null })
  const navigate = route.useNavigate()
  const queryClient = useQueryClient()
  const session = useSession()
  // Adding companies to a pipeline creates opportunities: the Pipeline menu plus Add/import deals.
  const canUsePipeline = hasAccess(session, 'crm') && hasAccess(session, 'crm.add')
  const canAdd = hasAccess(session, 'companies.add')
  const canDelete = hasAccess(session, 'companies.delete')
  const canSelect = hasAccess(session, 'companies.select')
  const canImport = hasAccess(session, 'companies.import')

  // Companies and Imports tabs, like Clients; without Imports there's only the list.
  const [storedTab, setTab] = useState<Tab>(() =>
    localStorage.getItem(TAB_STORAGE_KEY) === 'imports' ? 'imports' : 'companies',
  )
  const tab: Tab = canImport ? storedTab : 'companies'
  useEffect(() => {
    localStorage.setItem(TAB_STORAGE_KEY, storedTab)
  }, [storedTab])
  const tabsId = useId()
  const companiesTabId = `${tabsId}-companies-tab`
  const importsTabId = `${tabsId}-imports-tab`
  const companiesPanelId = `${tabsId}-companies-panel`
  const importsPanelId = `${tabsId}-imports-panel`
  function onTabKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next: Tab =
      event.key === 'Home'
        ? 'companies'
        : event.key === 'End'
          ? 'imports'
          : tab === 'companies'
            ? 'imports'
            : 'companies'
    setTab(next)
    document.getElementById(next === 'companies' ? companiesTabId : importsTabId)?.focus()
  }

  const [searching, setSearching] = useState(false)

  const { data, isPending, isFetching, isError, isPlaceholderData, refetch } = useQuery({
    ...companiesPageQuery(page, q, importFilter),
    enabled: tab === 'companies',
  })
  const busy = isFetching && isPlaceholderData
  const panelIsEmpty = !isPending && !busy && !isError && data?.total === 0

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [adding, setAdding] = useState(false)
  const [addingToPipeline, setAddingToPipeline] = useState(false)
  const [importing, setImporting] = useState(false)
  /** Imports tab › Move to pipeline: that import's companies, apart from the list's selection. */
  const [importToPipeline, setImportToPipeline] = useState<string[] | null>(null)
  const [deleting, setDeleting] = useState<Company | null>(null)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const [picked, setPicked] = useState<Company | null>(null)
  const viewingQuery = useQuery({ ...companyQuery(picked?.id ?? ''), enabled: !!picked })
  const viewing = picked ? (viewingQuery.data ?? picked) : null
  if (picked && viewingQuery.isError) setPicked(null)

  const goTo = (next: number) =>
    void navigate({ search: { page: next, q: q || undefined, importId: importFilter ?? undefined } })
  const changeImportFilter = (value: string | null) =>
    void navigate({ search: { page: 1, importId: value ?? undefined } })
  const toggleSelected = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // A page that no longer exists (after a delete, or an old link): go to the last one.
  useEffect(() => {
    if (data && page > data.totalPages) {
      void navigate({
        search: { page: Math.max(1, data.totalPages), q: q || undefined, importId: importFilter ?? undefined },
        replace: true,
      })
    }
  }, [data, page, q, importFilter, navigate])

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: COMPANIES_KEY }),
      queryClient.invalidateQueries({ queryKey: COMPANY_IMPORTS_KEY }),
      queryClient.invalidateQueries({ queryKey: CRM_KEY }),
    ])

  return (
    <div className="flex w-full flex-col px-5 pb-32 sm:min-h-0 sm:flex-1 sm:px-10 sm:py-10">
      <h1 className="sr-only">Companies</h1>
      <div className="sticky top-header z-20 -mx-5 flex h-header items-center justify-between gap-2 border-b border-line bg-canvas/90 px-5 backdrop-blur-sm sm:static sm:mx-0 sm:h-auto sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        {canImport ? (
          <div
            role="tablist"
            aria-label="Company sections"
            onKeyDown={onTabKeyDown}
            className="flex shrink-0 gap-1 rounded-xl bg-canvas p-1.5 shadow-well"
          >
            <TabButton
              id={companiesTabId}
              controls={companiesPanelId}
              selected={tab === 'companies'}
              onSelect={() => setTab('companies')}
            >
              Companies
            </TabButton>
            <TabButton
              id={importsTabId}
              controls={importsPanelId}
              selected={tab === 'imports'}
              onSelect={() => setTab('imports')}
            >
              Imports
            </TabButton>
          </div>
        ) : (
          <span />
        )}
        <div className="flex min-w-0 items-center justify-end gap-2">
          {tab === 'companies' && canSelect && selected.size > 0 ? (
            /* With a selection: Select (N) ▾, then Pipeline, then Delete. */
            <>
              <ClientSelectionMenu
                subject={COMPANY_IMPORTS}
                withImports={canImport}
                selected={selected}
                onChange={setSelected}
                pageIds={data?.items.map((company) => company.id) ?? []}
              />
              {canUsePipeline && (
                <Button
                  variant="primary"
                  onClick={() => setAddingToPipeline(true)}
                  aria-haspopup="dialog"
                  aria-label={`Add ${selected.size} selected ${selected.size === 1 ? 'company' : 'companies'} to a pipeline`}
                  title="Add to pipeline"
                  className="flex shrink-0 items-center whitespace-nowrap px-3.5!"
                >
                  <span className="flex items-center gap-1 leading-none">
                    Pipeline
                    <MdKeyboardDoubleArrowRight className="hidden text-[1.15em] sm:block" aria-hidden />
                  </span>
                </Button>
              )}
              {canDelete && (
                <Button
                  variant="danger"
                  onClick={() => setConfirmBulkDelete(true)}
                  aria-label={`Delete ${selected.size} selected companies`}
                  title={`Delete ${selected.size} selected companies`}
                  className="w-9 shrink-0 px-0!"
                >
                  <Trash2 size={16} strokeWidth={2} className="shrink-0" aria-hidden />
                </Button>
              )}
            </>
          ) : (
            <>
              {tab === 'companies' && (!panelIsEmpty || q || importFilter) && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => setSearching(true)}
                    aria-haspopup="dialog"
                    aria-label="Search companies"
                    title="Search companies"
                    className="w-9 px-0!"
                  >
                    <Search size={16} strokeWidth={2} className="shrink-0" aria-hidden />
                  </Button>
                  {canImport && (
                    <ImportFilterMenu subject={COMPANY_IMPORTS} value={importFilter} onChange={changeImportFilter} />
                  )}
                </>
              )}
              <AddClientMenu
                noun="company"
                onForm={canAdd ? () => setAdding(true) : undefined}
                onImport={canImport ? () => setImporting(true) : undefined}
              />
            </>
          )}
        </div>
      </div>

      {tab === 'imports' ? (
        <div
          id={importsPanelId}
          role="tabpanel"
          aria-labelledby={importsTabId}
          className="mt-4 flex min-h-[60vh] flex-col sm:min-h-72 sm:flex-1"
        >
          <ClientImportsPanel
            subject={COMPANY_IMPORTS}
            onImport={() => setImporting(true)}
            onViewRows={(item) => {
              changeImportFilter(item.id)
              setTab('companies')
            }}
            onMoveToCrm={canUsePipeline && canSelect ? (_item, ids) => setImportToPipeline(ids) : undefined}
          />
        </div>
      ) : (
      <div
        id={companiesPanelId}
        role={canImport ? 'tabpanel' : undefined}
        aria-labelledby={canImport ? companiesTabId : undefined}
        className={`mt-4 flex flex-col sm:min-h-72 sm:flex-1 ${
          panelIsEmpty || isPending || busy
            ? 'min-h-[60vh]'
            : 'min-h-[70vh] sm:overflow-hidden sm:rounded-xl sm:bg-surface sm:shadow-lift'
        }`}
      >
        {isPending || busy ? (
          <div className="grid flex-1 place-items-center">
            <Loader label="Loading companies" />
          </div>
        ) : isError ? (
          <div className="grid flex-1 place-items-center px-4 text-center">
            <div>
              <p className="text-body text-ink-2">Couldn’t load your companies.</p>
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          </div>
        ) : data.total === 0 ? (
          <CompaniesEmpty searching={Boolean(q || importFilter)} onAdd={canAdd ? () => setAdding(true) : undefined} />
        ) : (
          <>
            <ul
              aria-busy={busy}
              className="max-h-[calc(100dvh-11rem)] flex flex-col gap-3 overflow-y-auto overscroll-contain pb-20 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:hidden sm:max-h-none sm:overflow-visible sm:pb-0"
            >
              {data.items.map((company) => (
                <li key={company.id} className="relative rounded-xl bg-surface p-4 shadow-lift">
                  {canSelect && (
                    <div className="absolute top-3 right-3">
                      <SelectButton company={company} selected={selected.has(company.id)} onToggle={toggleSelected} />
                    </div>
                  )}
                  <div className={`flex items-start gap-3 ${canSelect ? 'pr-8' : ''}`}>
                    <span
                      aria-hidden
                      className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary-soft text-secondary-text"
                    >
                      <Building2 size={16} strokeWidth={1.9} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">{company.name}</p>
                      <p className="truncate text-caption text-ink-2">
                        {company.contactName}
                        {company.phone && <span className="text-ink-3"> · {company.phone}</span>}
                      </p>
                      {(websiteLabel(company) || company.email) && (
                        <p className="truncate text-caption text-ink-3">{websiteLabel(company) || company.email}</p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-3 text-label text-ink-2">
                    <span className="text-caption text-ink-3 tabular-nums">Added {addedOn(company.createdAt)}</span>
                    <div className="ml-auto flex items-center gap-2">
                      {canDelete && <DeleteButton company={company} onDelete={setDeleting} />}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setPicked(company)}
                        aria-haspopup="dialog"
                        aria-label={`View ${company.name}`}
                      >
                        View
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div aria-busy={busy} className="hidden min-h-0 flex-1 overflow-y-auto overscroll-contain sm:block">
              <table className="w-full table-fixed text-left text-body">
                <thead className="sticky top-0 z-10 bg-surface text-caption font-medium text-ink-3">
                  <tr className="bg-canvas/60 shadow-[inset_0_-1px_0_var(--line-strong)]">
                    {canSelect && (
                      <th scope="col" className="w-9 py-2.5 pr-1 pl-4">
                        <span className="sr-only">Select</span>
                      </th>
                    )}
                    <th scope="col" className="w-[20%] px-4 py-2.5 font-medium">
                      Name
                    </th>
                    <th scope="col" className="w-[19%] px-4 py-2.5 font-medium">
                      Contact
                    </th>
                    <th scope="col" className="w-[16%] px-4 py-2.5 font-medium">
                      Website
                    </th>
                    <th scope="col" className="w-[18%] px-4 py-2.5 font-medium">
                      Email
                    </th>
                    <th scope="col" className="w-[11%] px-4 py-2.5 font-medium whitespace-nowrap">
                      Added
                    </th>
                    <th scope="col" className="w-36 px-4 py-2.5 text-right font-medium whitespace-nowrap">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((company) => (
                    <tr key={company.id} className="border-b border-line">
                      {canSelect && (
                        <td className="py-3 pr-1 pl-4">
                          <SelectButton
                            company={company}
                            selected={selected.has(company.id)}
                            onToggle={toggleSelected}
                            compact
                          />
                        </td>
                      )}
                      <td className="max-w-0 px-4 py-3">
                        <p className="truncate font-medium text-ink">{company.name}</p>
                      </td>
                      {/* The contact person, with their phone under the name. */}
                      <td className="max-w-0 px-4 py-3">
                        <p className="truncate text-ink-2">{company.contactName}</p>
                        {company.phone && (
                          <p className="truncate text-caption text-ink-3 tabular-nums">{company.phone}</p>
                        )}
                      </td>
                      <td className="max-w-0 px-4 py-3">
                        <p className="truncate text-ink-2" title={company.website ?? undefined}>
                          {websiteLabel(company) || <span className="text-ink-3">—</span>}
                        </p>
                      </td>
                      <td className="max-w-0 px-4 py-3">
                        <p className="truncate text-ink-2" title={company.email ?? undefined}>
                          {company.email ?? <span className="text-ink-3">—</span>}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-label whitespace-nowrap text-ink-2 tabular-nums">
                        {addedOn(company.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {canDelete && <DeleteButton company={company} onDelete={setDeleting} />}
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setPicked(company)}
                            aria-haspopup="dialog"
                            aria-label={`View ${company.name}`}
                          >
                            View
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              total={data.total}
              pageSize={data.pageSize}
              onPageChange={goTo}
              busy={busy}
              noun={data.total === 1 ? 'company' : 'companies'}
              className="fixed inset-x-0 bottom-0 z-20 border-t border-line-strong bg-surface/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-sm sm:static sm:z-auto sm:shrink-0 sm:bg-canvas/60 sm:py-2.5 sm:backdrop-blur-none"
            />
          </>
        )}
      </div>
      )}

      <AddCompanyDialog open={adding} onOpenChange={setAdding} />
      <ClientImportModal open={importing} onOpenChange={setImporting} subject={COMPANY_IMPORTS} />
      <ClientCrmModal
        open={importToPipeline !== null}
        onOpenChange={(open) => !open && setImportToPipeline(null)}
        clientIds={importToPipeline ?? []}
        kind="company"
        onDone={() => {}}
      />
      <ClientCrmModal
        open={addingToPipeline}
        onOpenChange={setAddingToPipeline}
        clientIds={[...selected]}
        kind="company"
        onDone={() => setSelected(new Set())}
      />
      <SearchCompaniesDialog open={searching} onOpenChange={setSearching} onSelect={setPicked} />
      <CompanyDetailsDrawer key={viewing?.id ?? 'closed'} company={viewing} onClose={() => setPicked(null)} />
      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        tone="danger"
        icon={null}
        width="compact"
        title={`Delete ${deleting?.name ?? 'this company'}?`}
        description="This removes the company, along with its opportunities in every pipeline. This can’t be undone."
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        onConfirm={async () => {
          if (!deleting) return
          await removeCompany(deleting.id)
          await refresh()
          setDeleting(null)
        }}
      />
      <AlertDialog
        open={confirmBulkDelete}
        onOpenChange={setConfirmBulkDelete}
        tone="danger"
        icon={null}
        width="compact"
        title={`Delete ${selected.size} ${selected.size === 1 ? 'company' : 'companies'}?`}
        description="These companies are removed, along with their opportunities in every pipeline. This can’t be undone."
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        onConfirm={async () => {
          await removeCompaniesInChunks([...selected])
          await refresh()
          setSelected(new Set())
          setConfirmBulkDelete(false)
        }}
      />
    </div>
  )
}

/** Circular select control, as on the Clients page. */
function SelectButton({
  company,
  selected,
  onToggle,
  compact = false,
}: {
  company: Company
  selected: boolean
  onToggle: (id: string) => void
  compact?: boolean
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      aria-label={`Select ${company.name}`}
      onClick={() => onToggle(company.id)}
      className={`grid ${compact ? 'size-4' : 'size-5'} shrink-0 place-items-center rounded-full border transition-colors ${
        selected ? 'border-secondary bg-secondary text-on-secondary' : 'border-line-strong text-transparent hover:border-ink-3'
      }`}
    >
      <Check size={compact ? 10 : 12} strokeWidth={3} aria-hidden />
    </button>
  )
}

function DeleteButton({ company, onDelete }: { company: Company; onDelete: (company: Company) => void }) {
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={() => onDelete(company)}
      aria-label={`Delete ${company.name}`}
      title="Delete company"
      className="w-8 px-0! text-danger"
    >
      <Trash2 size={15} strokeWidth={2} aria-hidden />
    </Button>
  )
}

/** Before there are companies: a drawing that adds one, a heading, one sentence. */
function CompaniesEmpty({ searching, onAdd }: { searching: boolean; onAdd?: () => void }) {
  return (
    <div className="grid flex-1 place-items-center px-6 py-10 text-center">
      <div className="max-w-sm">
        <IllustrationButton label="Add a company" onClick={searching ? undefined : onAdd}>
          <svg viewBox="0 0 240 120" aria-hidden className="mx-auto block h-auto w-full max-w-[220px]" fill="none">
            {/* Two buildings: the businesses you sell to. */}
            <rect x="62" y="34" width="58" height="70" rx="8" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.5" />
            <rect x="112" y="20" width="68" height="84" rx="8" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.5" />
            {[0, 1, 2].map((row) =>
              [0, 1].map((col) => (
                <rect
                  key={`a${row}${col}`}
                  x={74 + col * 18}
                  y={46 + row * 16}
                  width="10"
                  height="8"
                  rx="2"
                  fill="var(--line-strong)"
                  opacity="0.8"
                />
              )),
            )}
            {[0, 1, 2, 3].map((row) =>
              [0, 1, 2].map((col) => (
                <rect
                  key={`b${row}${col}`}
                  x={124 + col * 17}
                  y={32 + row * 15}
                  width="10"
                  height="8"
                  rx="2"
                  fill={row === 1 && col === 1 ? 'var(--secondary)' : 'var(--secondary-soft)'}
                  stroke="var(--secondary)"
                  strokeWidth="1"
                />
              )),
            )}
            <circle cx="182" cy="26" r="13" fill="var(--secondary)" />
            <path d="M182 19.5v13M175.5 26h13" stroke="var(--on-secondary)" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </IllustrationButton>
        <h2 className="mt-4 text-title font-semibold tracking-title text-ink">
          {searching ? 'No companies match' : 'No companies yet'}
        </h2>
        <p className="mx-auto mt-1.5 max-w-[38ch] text-body text-ink-2">
          {searching
            ? 'No company matches that search. Try another name, contact, website, email or phone.'
            : 'Add the businesses you sell to. Their opportunities go in Companies pipelines.'}
        </p>
      </div>
    </div>
  )
}
