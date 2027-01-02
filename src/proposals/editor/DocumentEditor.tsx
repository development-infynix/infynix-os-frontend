import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { FormField } from '@/components/FormField'
import type { Proposal, ProposalDocument } from '@/lib/proposals'
import { DocumentView } from '../document/DocumentView'
import { PreviewPane } from '../document/PreviewPane'
import { priceDocument, taxModeFor } from '../pricing'
import { ContentPanel } from './ContentPanel'
import { DesignPanel } from './DesignPanel'
import { DetailsFields, SignOffFields } from './DetailsFields'
import { TextArea } from './fields'
import { ItemsEditor } from './ItemsEditor'
import { missingGroups } from '../blocks'
import type { DraftEditor } from './useProposalDraft'

const TABS = ['content', 'pricing', 'design', 'details'] as const
type Tab = (typeof TABS)[number]
const TAB_LABEL: Record<Tab, string> = { content: 'Content', pricing: 'Pricing', design: 'Design', details: 'Details' }

/** True below `lg`, where Edit and Preview are two tabs. */
function useNarrow() {
  const [query] = useState(() => window.matchMedia('(min-width: 1024px)'))
  const [narrow, setNarrow] = useState(!query.matches)
  useEffect(() => {
    const on = () => setNarrow(!query.matches)
    query.addEventListener('change', on)
    return () => query.removeEventListener('change', on)
  }, [query])
  return narrow
}

/** The draft as a document to draw, priced with the same arithmetic as the server. */
export function useDraftDocument(proposal: Proposal, draft: DraftEditor['draft'], uploads: Record<string, string>): ProposalDocument {
  return useMemo(() => {
    const { brand, files } = proposal.document
    const taxMode = taxModeFor(brand, draft.buyer.stateCode || null)
    const { sealId, signatureId, ...content } = draft
    return {
      ...proposal.document,
      ...content,
      taxMode,
      totals: priceDocument(draft.items, taxMode),
      seal: proposal.seals.find((image) => image.id === sealId) ?? null,
      signature: proposal.signatures.find((image) => image.id === signatureId) ?? null,
      files: { ...files, ...uploads },
    }
  }, [proposal, draft, uploads])
}

/**
 * Editing a draft: the fields on the left and the A4 page on the right, or two
 * tabs on a small screen. A quote is one form; a proposal is the studio, with
 * Content, Pricing, Design and Details.
 */
export function DocumentEditor({
  proposal,
  editor,
  doc,
  onUploaded,
  overflowing,
  onOverflow,
}: {
  proposal: Proposal
  editor: DraftEditor
  doc: ProposalDocument
  onUploaded: (image: { key: string; url: string }) => void
  overflowing: string[]
  onOverflow: (pageIds: string[]) => void
}) {
  const { draft, update, undo, redo } = editor
  const narrow = useNarrow()
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const [tab, setTab] = useState<Tab>('content')
  const [pageId, setPageId] = useState<string | null>(draft.pages[0]?.id ?? null)
  const [blockId, setBlockId] = useState<string | null>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const isQuote = proposal.kind === 'quote'
  const missing = missingGroups(draft.pages, draft.items)

  function openPage(id: string) {
    setPageId(id)
    setBlockId(null)
    previewRef.current?.querySelector(`[data-sheet="${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  function pickBlock(page: string, block: string) {
    setTab('content')
    setView('edit')
    setPageId(page)
    setBlockId(block)
    requestAnimationFrame(() => document.querySelector(`[data-block="${block}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return
    const key = event.key.toLowerCase()
    const action = key === 'z' && !event.shiftKey ? undo : key === 'y' || (key === 'z' && event.shiftKey) ? redo : undefined
    if (action === undefined) return
    // Ours, not the field's own: the draft is one history.
    event.preventDefault()
    action?.()
  }

  const items = <ItemsEditor items={draft.items} totals={doc.totals} taxMode={doc.taxMode} grouped={!isQuote} update={update} />

  return (
    <div onKeyDown={onKeyDown} className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(22rem,27rem)_1fr]">
      {narrow && (
        <div className="border-b border-line px-4 py-2 sm:px-6">
          <Segments value={view} options={[['edit', 'Edit'], ['preview', 'Preview']]} onChange={setView} label="Edit or preview" />
        </div>
      )}
      <div className={`min-h-0 flex-col border-line lg:flex lg:border-r ${view === 'edit' ? 'flex flex-1' : 'hidden'}`}>
        {!isQuote && (
          <div className="border-b border-line px-4 py-2 sm:px-6 lg:px-4">
            <Segments value={tab} options={TABS.map((t) => [t, TAB_LABEL[t]])} onChange={setTab} label="Studio sections" />
          </div>
        )}
        <div className="min-h-0 flex-1 px-4 py-5 pb-24 sm:overflow-y-auto sm:px-6 lg:px-4">
          {isQuote ? (
            <div className="flex flex-col gap-8">
              <Section title="Details">
                <DetailsFields draft={draft} update={update} />
              </Section>
              <Section title="Items">{items}</Section>
              <Section title="Notes and terms">
                <div className="flex flex-col gap-4">
                  {(['notes', 'terms'] as const).map((key) => (
                    <FormField key={key} label={key === 'notes' ? 'Notes' : 'Terms'} htmlFor={`doc-${key}`}>
                      <TextArea id={`doc-${key}`} max={5000} value={draft[key]} onChange={(text) => update((d) => ({ ...d, [key]: text }), key)} />
                    </FormField>
                  ))}
                </div>
              </Section>
              <Section title="Sign-off">
                <SignOffFields draft={draft} update={update} proposal={proposal} />
              </Section>
            </div>
          ) : tab === 'content' ? (
            <>
              {missing.length > 0 && (
                <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-3 py-2.5 text-label text-danger">
                  No item in Pricing has the group {missing.map((name) => `“${name}”`).join(', ')}, so that price prints empty.
                </p>
              )}
              <ContentPanel
                draft={draft}
                update={update}
                files={doc.files}
                onUploaded={onUploaded}
                overflowing={overflowing}
                pageId={pageId}
                onPage={openPage}
                blockId={blockId}
                onBlock={setBlockId}
                sheet={narrow}
              />
            </>
          ) : tab === 'pricing' ? (
            items
          ) : tab === 'design' ? (
            <DesignPanel draft={draft} update={update} proposal={proposal} files={doc.files} onUploaded={onUploaded} />
          ) : (
            <DetailsFields draft={draft} update={update} />
          )}
        </div>
      </div>
      {/* Kept in the page while hidden on small screens (laid out, not drawn), so the overflow check still works. */}
      <div
        ref={previewRef}
        aria-hidden={narrow && view === 'edit'}
        inert={narrow && view === 'edit'}
        className={
          narrow && view === 'edit'
            ? 'pointer-events-none invisible absolute h-0 w-full overflow-hidden'
            : 'min-h-0 flex-1 bg-surface-hover px-4 py-5 sm:overflow-y-auto sm:px-6'
        }
      >
        <PreviewPane>
          <DocumentView doc={doc} onOverflow={onOverflow} onPickBlock={isQuote ? undefined : pickBlock} />
        </PreviewPane>
      </div>
    </div>
  )
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title}>
    <h2 className="mb-3 text-title font-semibold tracking-title text-ink">{title}</h2>
    {children}
  </section>
)

function Segments<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: (readonly [T, string])[]
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-xl bg-canvas p-1.5 shadow-well">
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`h-8 min-w-0 flex-1 rounded-lg px-2 text-label ${value === key ? 'btn btn-primary' : 'font-medium text-ink-2 hover:bg-surface-hover hover:text-ink'}`}
        >
          {name}
        </button>
      ))}
    </div>
  )
}
