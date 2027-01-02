import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  Archive, ArchiveRestore, ArrowLeft, Check, CircleX, Copy, Ellipsis, History, Pencil, Printer, Redo2, Send, Trash2, Undo2,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertDialog } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Loader } from '@/components/Loader'
import { hasAccess } from '@/lib/access'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/auth'
import { CRM_KEY } from '@/lib/crm'
import {
  archiveProposal,
  deleteProposal,
  duplicateProposal,
  KIND_LABEL,
  PROPOSALS_KEY,
  proposalKey,
  proposalQuery,
  proposalVersionQuery,
  setProposalStatus,
  type Proposal,
  type ProposalStatus,
} from '@/lib/proposals'
import { HistoryDrawer } from '../components/HistoryDrawer'
import { StatusChip } from '../components/StatusChip'
import { DocumentView } from '../document/DocumentView'
import { PreviewPane } from '../document/PreviewPane'
import { usePrintDocument } from '../document/usePrintDocument'
import { DocumentEditor, useDraftDocument } from '../editor/DocumentEditor'
import { IconButton } from '../editor/IconButton'
import { useProposalDraft, type SaveState } from '../editor/useProposalDraft'

/** Signed links to logos and images last 15 minutes. */
const LINK_REFRESH_MS = 10 * 60_000

/** One quote or proposal: the editor while it's a draft, the page as it was sent after that. */
export function ProposalPage({ id }: { id: string }) {
  const query = useQuery({ ...proposalQuery(id), refetchInterval: LINK_REFRESH_MS })
  const session = useSession()
  const queryClient = useQueryClient()
  // Bumped by Reload after a conflict: the editor starts again from the server's copy.
  const [round, setRound] = useState(0)

  if (query.isError && !query.data) {
    return (
      <Centered>
        <p className="text-body text-ink-2">
          {query.error instanceof ApiError && query.error.status === 404 ? query.error.message : 'Couldn’t open this document.'}
        </p>
        <div className="mt-3 flex justify-center gap-2">
          <Link to="/proposals" className="btn btn-secondary h-8 px-3 text-label">
            Back to the list
          </Link>
          <Button size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      </Centered>
    )
  }
  // Never start editing from a remembered copy: it may be older than what's saved.
  if (!query.data || !query.isFetchedAfterMount) {
    return (
      <Centered>
        <Loader label="Opening" />
      </Centered>
    )
  }

  const proposal = query.data
  const changed = (next: Proposal) => {
    queryClient.setQueryData(proposalKey(id), next)
    void queryClient.invalidateQueries({ queryKey: [...PROPOSALS_KEY, 'list'] })
    // The deal's list of documents and its history.
    if (next.deal) {
      void queryClient.invalidateQueries({ queryKey: [...PROPOSALS_KEY, 'deal', next.deal.id] })
      void queryClient.invalidateQueries({ queryKey: CRM_KEY })
    }
  }
  const editable = proposal.status === 'draft' && !proposal.archivedAt && hasAccess(session, 'proposals.create')
  return editable ? (
    <DraftPage
      key={`${id}-${proposal.versionNo}-${round}`}
      proposal={proposal}
      onChanged={changed}
      onReload={async () => {
        await query.refetch()
        setRound((n) => n + 1)
      }}
    />
  ) : (
    <ReadOnlyPage key={id} proposal={proposal} onChanged={changed} />
  )
}

interface PageProps {
  proposal: Proposal
  onChanged: (proposal: Proposal) => void
}

function DraftPage({ proposal, onChanged, onReload }: PageProps & { onReload: () => Promise<void> }) {
  const queryClient = useQueryClient()
  const session = useSession()
  const [uploads, setUploads] = useState<Record<string, string>>({})
  const [overflowing, setOverflowing] = useState<string[]>([])
  const [version, setVersion] = useState<number | null>(null)
  const editor = useProposalDraft(proposal, (_, revision) => {
    // Keep the remembered copy's revision right; its content is only read again when the page opens.
    queryClient.setQueryData<Proposal>(proposalKey(proposal.id), (old) => old && { ...old, revision })
    void queryClient.invalidateQueries({ queryKey: [...PROPOSALS_KEY, 'list'] })
  })
  const doc = useDraftDocument(proposal, editor.draft, uploads)
  const { print, printRoot } = usePrintDocument(doc)
  const blocked = overflowing.length > 0 ? 'A page is longer than A4. Fix it first.' : null

  if (version !== null) return <VersionPage proposal={proposal} versionNo={version} onBack={() => setVersion(null)} />
  return (
    <Shell
      proposal={{ ...proposal, title: editor.draft.title }}
      onChanged={onChanged}
      onVersion={setVersion}
      beforeAction={editor.flush}
      tools={
        <>
          <SaveNote state={editor.state} onRetry={() => void editor.flush()} onReload={() => void onReload()} />
          <IconButton label="Undo" icon={Undo2} disabled={!editor.undo} onClick={() => editor.undo?.()} />
          <IconButton label="Redo" icon={Redo2} disabled={!editor.redo} onClick={() => editor.redo?.()} />
        </>
      }
      print={print}
      blocked={blocked}
      main={
        hasAccess(session, 'proposals.send') && (
          <StatusButton
            proposal={proposal}
            to="sent"
            label="Mark as sent"
            icon={Send}
            title={`Mark ${proposal.code} as sent?`}
            description="This saves it as it is now, for your records. Print or save the PDF and send it yourself. To change it later, revise it."
            blocked={blocked}
            revision={async () => ((await editor.flush()) ? editor.currentRevision() : null)}
            onChanged={onChanged}
          />
        )
      }
    >
      <DocumentEditor
        proposal={proposal}
        editor={editor}
        doc={doc}
        onUploaded={({ key, url }) => setUploads((all) => ({ ...all, [key]: url }))}
        overflowing={overflowing}
        onOverflow={setOverflowing}
      />
      {printRoot}
    </Shell>
  )
}

function ReadOnlyPage({ proposal, onChanged }: PageProps) {
  const session = useSession()
  const [version, setVersion] = useState<number | null>(null)
  const { print, printRoot } = usePrintDocument(proposal.document)
  const canSend = hasAccess(session, 'proposals.send') && !proposal.archivedAt
  const open = proposal.status === 'sent' || proposal.status === 'expired'
  const action = { proposal, onChanged, revision: async () => proposal.revision }

  if (version !== null) return <VersionPage proposal={proposal} versionNo={version} onBack={() => setVersion(null)} />
  return (
    <Shell
      proposal={proposal}
      onChanged={onChanged}
      onVersion={setVersion}
      print={print}
      main={
        canSend && (
          <>
            {(open || proposal.status === 'declined') && (
              <StatusButton
                {...action}
                to="draft"
                label="Revise"
                icon={Pencil}
                variant="secondary"
                title={`Revise ${proposal.code}?`}
                description={`It goes back to draft so you can change it. Version ${proposal.versionNo} stays in its history, exactly as it was sent.`}
              />
            )}
            {open && (
              <>
                <StatusButton
                  {...action}
                  to="declined"
                  label="Declined"
                  icon={CircleX}
                  variant="secondary"
                  title={`Mark ${proposal.code} declined?`}
                  description="You can still revise it and send it again."
                />
                <StatusButton
                  {...action}
                  to="accepted"
                  label="Accepted"
                  icon={Check}
                  title={`Mark ${proposal.code} accepted?`}
                  description={`This can’t be undone.${proposal.deal ? ' The deal’s history notes it; mark the deal Won yourself.' : ''}`}
                />
              </>
            )}
          </>
        )
      }
    >
      <Sheets>
        <DocumentView doc={proposal.document} />
      </Sheets>
      {printRoot}
    </Shell>
  )
}

/** A version exactly as it was sent. */
function VersionPage({ proposal, versionNo, onBack }: { proposal: Proposal; versionNo: number; onBack: () => void }) {
  const query = useQuery({ ...proposalVersionQuery(proposal.id, versionNo), refetchInterval: LINK_REFRESH_MS })
  const { print, printRoot } = usePrintDocument(query.data ?? null)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2 sm:px-6">
        <Button size="sm" onClick={onBack}>
          <ArrowLeft size={15} strokeWidth={2} aria-hidden />
          Back
        </Button>
        <p className="min-w-0 flex-1 truncate text-label text-ink-2">
          {proposal.code}, version {versionNo} as it was sent
        </p>
        <Button size="sm" onClick={print} disabled={!query.data}>
          <Printer size={15} strokeWidth={2} aria-hidden />
          Print
        </Button>
      </div>
      {query.data ? (
        <Sheets>
          <DocumentView doc={query.data} />
        </Sheets>
      ) : (
        <Centered>
          {query.isError ? (
            <Button size="sm" onClick={() => void query.refetch()}>
              Couldn’t open it. Try again
            </Button>
          ) : (
            <Loader label="Opening the version" />
          )}
        </Centered>
      )}
      {printRoot}
    </div>
  )
}

/* ── Pieces ───────────────────────────────────────────────────────────── */

const Centered = ({ children }: { children: ReactNode }) => (
  <div className="grid min-h-64 flex-1 place-items-center px-4 text-center">
    <div>{children}</div>
  </div>
)

const Sheets = ({ children }: { children: ReactNode }) => (
  <div className="min-h-0 flex-1 bg-surface-hover px-4 py-5 sm:overflow-y-auto sm:px-6">
    <PreviewPane>{children}</PreviewPane>
  </div>
)

/** The bar above a document: back, its number and status, and what can be done with it. */
function Shell({
  proposal,
  onChanged,
  onVersion,
  beforeAction,
  tools,
  print,
  blocked = null,
  main,
  children,
}: PageProps & {
  onVersion: (versionNo: number) => void
  /** Saves the draft first; false when it couldn't. */
  beforeAction?: () => Promise<boolean>
  tools?: ReactNode
  print: () => void
  /** Why it can't be printed or sent yet. */
  blocked?: string | null
  main: ReactNode
  children: ReactNode
}) {
  const session = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [history, setHistory] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Print was pressed while it couldn't: the reason shows until it's fixed. */
  const [refused, setRefused] = useState(false)
  const note = (refused && blocked) || error
  const canCreate = hasAccess(session, 'proposals.create')

  async function run(action: () => Promise<void>) {
    setError(null)
    try {
      if (beforeAction && !(await beforeAction())) return setError('Save your changes first.')
      await action()
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status !== 500 ? cause.message : 'That didn’t work. Try again.')
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="sticky top-header z-20 flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-line bg-canvas px-4 py-2 sm:static sm:px-6 lg:px-4">
        <Link
          to="/proposals"
          aria-label="Back to Proposals & Quotes"
          className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
        >
          <ArrowLeft size={18} strokeWidth={1.9} aria-hidden />
        </Link>
        <div className="min-w-0 flex-1 basis-40">
          <h1 className="truncate font-medium text-ink">{proposal.title || KIND_LABEL[proposal.kind]}</h1>
          <p className="flex items-center gap-2 text-caption text-ink-3 tabular-nums">
            {proposal.code}
            <StatusChip status={proposal.archivedAt ? 'archived' : proposal.status} />
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {tools}
          <Button size="sm" onClick={() => {
              setRefused(!!blocked)
              if (!blocked) print()
            }}>
            <Printer size={15} strokeWidth={2} aria-hidden />
            Print
          </Button>
          <MoreMenu
            items={[
              { label: 'Details and history', icon: History, onSelect: () => setHistory(true) },
              ...(canCreate
                ? [
                    {
                      label: 'Duplicate',
                      icon: Copy,
                      onSelect: () =>
                        void run(async () => {
                          const copy = await duplicateProposal(proposal.id)
                          void queryClient.invalidateQueries({ queryKey: [...PROPOSALS_KEY, 'list'] })
                          await navigate({ to: '/proposals/$id', params: { id: copy.id } })
                        }),
                    },
                  ]
                : []),
              ...(hasAccess(session, 'proposals.archive')
                ? [
                    {
                      label: proposal.archivedAt ? 'Restore' : 'Archive',
                      icon: proposal.archivedAt ? ArchiveRestore : Archive,
                      onSelect: () => void run(async () => onChanged(await archiveProposal(proposal.id, !proposal.archivedAt))),
                    },
                  ]
                : []),
              ...(canCreate && proposal.status === 'draft' && proposal.versionNo === 0
                ? [{ label: 'Delete', icon: Trash2, danger: true, onSelect: () => setDeleting(true) }]
                : []),
            ]}
          />
          {main}
        </div>
        {note && (
          <p role="alert" className="w-full text-label text-danger">
            {note}
          </p>
        )}
      </div>
      {children}
      <HistoryDrawer
        proposal={proposal}
        open={history}
        onClose={() => setHistory(false)}
        isOwner={session.user.role === 'owner'}
        onChanged={onChanged}
        onVersion={onVersion}
      />
      <AlertDialog
        open={deleting}
        onOpenChange={setDeleting}
        tone="danger"
        icon={null}
        width="compact"
        title={`Delete ${proposal.code}?`}
        description="This draft was never sent. Its number isn’t used again. This can’t be undone."
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        onConfirm={async () => {
          await beforeAction?.()
          await deleteProposal(proposal.id)
          void queryClient.invalidateQueries({ queryKey: [...PROPOSALS_KEY, 'list'] })
          if (proposal.deal) void queryClient.invalidateQueries({ queryKey: [...PROPOSALS_KEY, 'deal', proposal.deal.id] })
          await navigate({ to: '/proposals' })
        }}
      />
    </div>
  )
}

/** Changes the status, after asking. */
function StatusButton({
  proposal,
  to,
  label,
  icon: Icon,
  title,
  description,
  variant = 'primary',
  blocked = null,
  revision,
  onChanged,
}: PageProps & {
  to: ProposalStatus
  label: string
  icon: LucideIcon
  title: string
  description: string
  variant?: 'primary' | 'secondary'
  blocked?: string | null
  /** The revision on screen, saved first; null when it couldn't be saved. */
  revision: () => Promise<number | null>
}) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button size="sm" variant={variant} onClick={() => setAsking(true)} aria-haspopup="dialog">
        <Icon size={15} strokeWidth={2} aria-hidden />
        {label}
      </Button>
      <AlertDialog
        open={asking}
        onOpenChange={setAsking}
        icon={null}
        width="compact"
        title={title}
        description={description}
        confirmLabel={label}
        pendingLabel="Saving…"
        onConfirm={async () => {
          if (blocked) throw new ApiError(400, blocked)
          const current = await revision()
          if (current === null) throw new ApiError(400, 'Your last changes couldn’t be saved. Fix that first.')
          onChanged(await setProposalStatus(proposal.id, to, current))
        }}
      />
    </>
  )
}

function SaveNote({ state, onRetry, onReload }: { state: SaveState; onRetry: () => void; onReload: () => void }) {
  if ('message' in state) {
    return (
      <p role="alert" className="flex items-center gap-2 text-label text-danger">
        {state.status === 'invalid' ? `Not saved: ${state.message}` : state.message}
        {state.status === 'error' && (
          <Button size="sm" onClick={onRetry}>
            Try again
          </Button>
        )}
        {state.status === 'conflict' && (
          <Button size="sm" onClick={onReload}>
            Reload
          </Button>
        )}
      </p>
    )
  }
  return (
    <p role="status" className="text-caption text-ink-3">
      {state.status === 'saved' ? 'Saved' : 'Saving…'}
    </p>
  )
}

interface MoreItem {
  label: string
  icon: LucideIcon
  onSelect: () => void
  danger?: boolean
}

function MoreMenu({ items }: { items: MoreItem[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => !ref.current?.contains(event.target as Node) && setOpen(false)
    const onKey = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <Button size="sm" onClick={() => setOpen((on) => !on)} aria-haspopup="menu" aria-expanded={open} aria-label="More actions" className="w-8 px-0!">
        <Ellipsis size={16} strokeWidth={2} aria-hidden />
      </Button>
      {open && (
        <ul role="menu" aria-label="More actions" className="absolute top-full right-0 z-30 mt-1.5 w-52 rounded-lg bg-surface py-1 shadow-dialog">
          {items.map(({ label, icon: Icon, onSelect, danger }) => (
            <li key={label} role="presentation">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onSelect()
                }}
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-body hover:bg-surface-hover ${danger ? 'text-danger' : 'text-ink'}`}
              >
                <Icon size={15} strokeWidth={2} aria-hidden className={danger ? '' : 'text-ink-3'} />
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
