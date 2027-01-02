import { ChevronDown, Copy, Eye, EyeOff, Plus, Trash2, TriangleAlert, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/Button'
import { FormField } from '@/components/FormField'
import type { ProposalBlock, ProposalDraft, ProposalPage } from '@/lib/proposals'
import { BLOCK_TYPES, BLOCKS, blockSummary, groupsOf, newBlock, newId, newPage } from '../blocks'
import { BlockForm } from './BlockForm'
import { IconButton } from './IconButton'
import { SortableList } from './SortableList'
import type { UpdateDraft } from './useProposalDraft'

const MAX_PAGES = 40
const MAX_BLOCKS = 40

interface ContentPanelProps {
  draft: ProposalDraft
  update: UpdateDraft
  files: Record<string, string>
  onUploaded: (image: { key: string; url: string }) => void
  /** Pages whose content doesn't fit on A4. */
  overflowing: string[]
  pageId: string | null
  onPage: (id: string) => void
  blockId: string | null
  onBlock: (id: string | null) => void
  /** Phones: a block's fields open in a full-screen sheet instead of under its row. */
  sheet: boolean
}

/** Content: the pages, then the chosen page's blocks. */
export function ContentPanel({ draft, update, files, onUploaded, overflowing, pageId, onPage, blockId, onBlock, sheet }: ContentPanelProps) {
  const titleId = useId()
  const [adding, setAdding] = useState(false)
  const page = draft.pages.find((p) => p.id === pageId) ?? draft.pages[0]
  const groups = groupsOf(draft.items)

  const setPages = (change: (pages: ProposalPage[]) => ProposalPage[], tag?: string) =>
    update((d) => ({ ...d, pages: change(d.pages) }), tag)
  const editPage = (id: string, change: (page: ProposalPage) => ProposalPage, tag?: string) =>
    setPages((pages) => pages.map((p) => (p.id === id ? change(p) : p)), tag)
  const setBlocks = (change: (blocks: ProposalBlock[]) => ProposalBlock[], tag?: string) =>
    page && editPage(page.id, (p) => ({ ...p, blocks: change(p.blocks) }), tag)
  const editBlock = (block: ProposalBlock, patch: Record<string, unknown>) =>
    setBlocks(
      (blocks) => blocks.map((b) => (b.id === block.id ? ({ ...b, data: { ...b.data, ...patch } } as ProposalBlock) : b)),
      `block-${block.id}-${Object.keys(patch).join()}`,
    )

  function addPage() {
    const added = newPage()
    setPages((pages) => [...pages, added])
    onPage(added.id)
  }

  const form = (block: ProposalBlock) => (
    <BlockForm key={block.id} block={block} groups={groups} files={files} onUploaded={onUploaded} onChange={(patch) => editBlock(block, patch)} />
  )
  const open = page?.blocks.find((block) => block.id === blockId)

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Pages">
        <h2 className="mb-2 text-label font-semibold text-ink">Pages</h2>
        <SortableList
          items={draft.pages}
          nameOf={(p) => p.title || 'page'}
          onReorder={(pages) => setPages(() => pages)}
          className="rounded-xl bg-surface p-1.5 shadow-lift"
        >
          {(p, grip) => {
            const selected = p.id === page?.id
            return (
              <div className={`flex items-center rounded-lg ${selected ? 'bg-secondary-soft' : ''}`}>
                {grip}
                <button
                  type="button"
                  onClick={() => onPage(p.id)}
                  aria-current={selected || undefined}
                  className={`flex h-9 min-w-0 flex-1 items-center gap-2 px-1.5 text-left ${p.hidden ? 'text-ink-3' : selected ? 'font-medium text-secondary-text' : 'text-ink'}`}
                >
                  <span className="truncate">{p.title || 'Untitled page'}</span>
                  {p.hidden && <span className="shrink-0 text-caption">Hidden</span>}
                  {overflowing.includes(p.id) && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-caption text-danger">
                      <TriangleAlert size={13} strokeWidth={2} aria-hidden />
                      Too long
                    </span>
                  )}
                </button>
                {selected && (
                  <>
                    <IconButton label={p.hidden ? 'Show page' : 'Hide page'} icon={p.hidden ? EyeOff : Eye} onClick={() => editPage(p.id, (x) => ({ ...x, hidden: !x.hidden }))} />
                    <IconButton
                      label="Duplicate page"
                      icon={Copy}
                      disabled={draft.pages.length >= MAX_PAGES}
                      onClick={() => {
                        const copy = { ...p, id: newId(), blocks: p.blocks.map((b) => ({ ...b, id: newId() })) }
                        setPages((pages) => pages.flatMap((x) => (x.id === p.id ? [x, copy] : [x])))
                        onPage(copy.id)
                      }}
                    />
                    <IconButton label="Delete page" icon={Trash2} danger onClick={() => setPages((pages) => pages.filter((x) => x.id !== p.id))} />
                  </>
                )}
              </div>
            )
          }}
        </SortableList>
        <Button size="sm" className="mt-3" onClick={addPage} disabled={draft.pages.length >= MAX_PAGES}>
          <Plus size={15} strokeWidth={2.2} aria-hidden />
          Add page
        </Button>
      </section>

      {page && (
        <section aria-label={`${page.title || 'Page'} blocks`}>
          <FormField label="Page name" htmlFor={titleId} hint="Only you see this name.">
            <input
              id={titleId}
              maxLength={120}
              value={page.title}
              onChange={(event) => editPage(page.id, (p) => ({ ...p, title: event.target.value }), `page-${page.id}`)}
              className="field-input"
            />
          </FormField>
          {overflowing.includes(page.id) && (
            <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2.5 text-label text-danger">
              This page is longer than A4. Shorten it, or move a block to another page.
            </p>
          )}
          <h2 className="mt-5 mb-2 text-label font-semibold text-ink">Blocks</h2>
          <SortableList items={page.blocks} nameOf={(b) => BLOCKS[b.type].label} onReorder={(blocks) => setBlocks(() => blocks)} className="flex flex-col gap-2">
            {(block, grip) => {
              const { label, icon: Icon } = BLOCKS[block.type]
              const isOpen = block.id === blockId
              const summary = blockSummary(block)
              return (
                <div className="rounded-xl bg-surface shadow-lift" data-block={block.id}>
                  <div className="flex items-center gap-1 p-1.5">
                    {grip}
                    <button
                      type="button"
                      onClick={() => onBlock(isOpen ? null : block.id)}
                      aria-expanded={isOpen}
                      aria-haspopup={sheet ? 'dialog' : undefined}
                      className={`flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left hover:bg-surface-hover ${block.hidden ? 'text-ink-3' : 'text-ink'}`}
                    >
                      <Icon size={16} strokeWidth={1.9} aria-hidden className="shrink-0 text-ink-3" />
                      <span className="shrink-0 font-medium">{label}</span>
                      <span className="min-w-0 flex-1 truncate text-caption text-ink-3">{block.hidden ? 'Hidden' : summary}</span>
                      <ChevronDown size={16} strokeWidth={2} aria-hidden className={`shrink-0 text-ink-3 transition-transform duration-press ${isOpen && !sheet ? 'rotate-180' : sheet ? '-rotate-90' : ''}`} />
                    </button>
                  </div>
                  {isOpen && !sheet && (
                    <div className="border-t border-line p-3.5">
                      {form(block)}
                      <BlockActions block={block} setBlocks={setBlocks} full={page.blocks.length >= MAX_BLOCKS} />
                    </div>
                  )}
                </div>
              )
            }}
          </SortableList>

          {adding ? (
            <div className="mt-3 rounded-xl bg-surface p-2 shadow-lift">
              <div className="flex items-center justify-between py-1 pr-1 pl-2">
                <h3 className="text-label font-semibold text-ink">Add a block</h3>
                <IconButton label="Close" icon={X} onClick={() => setAdding(false)} />
              </div>
              <ul className="grid grid-cols-1 gap-0.5 min-[420px]:grid-cols-2">
                {BLOCK_TYPES.map((type) => {
                  const { label, help, icon: Icon } = BLOCKS[type]
                  return (
                    <li key={type}>
                      <button
                        type="button"
                        onClick={() => {
                          const block = newBlock(type)
                          setBlocks((blocks) => [...blocks, block])
                          setAdding(false)
                          onBlock(block.id)
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-surface-hover"
                      >
                        <Icon size={17} strokeWidth={1.9} aria-hidden className="shrink-0 text-secondary-text" />
                        <span className="min-w-0">
                          <span className="block text-label font-medium text-ink">{label}</span>
                          <span className="block truncate text-caption text-ink-3">{help}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : (
            <Button size="sm" className="mt-3" onClick={() => setAdding(true)} disabled={page.blocks.length >= MAX_BLOCKS}>
              <Plus size={15} strokeWidth={2.2} aria-hidden />
              Add block
            </Button>
          )}
        </section>
      )}

      {sheet && page && (
        <BlockSheet title={open ? BLOCKS[open.type].label : ''} open={!!open} onClose={() => onBlock(null)}>
          {open && (
            <>
              {form(open)}
              <BlockActions block={open} setBlocks={setBlocks} full={page.blocks.length >= MAX_BLOCKS} />
            </>
          )}
        </BlockSheet>
      )}
    </div>
  )
}

function BlockActions({
  block,
  setBlocks,
  full,
}: {
  block: ProposalBlock
  setBlocks: (change: (blocks: ProposalBlock[]) => ProposalBlock[]) => void
  full: boolean
}) {
  return (
    <div className="mt-3 flex justify-end gap-1">
      <IconButton
        label={block.hidden ? 'Show block' : 'Hide block'}
        icon={block.hidden ? EyeOff : Eye}
        onClick={() => setBlocks((blocks) => blocks.map((b) => (b.id === block.id ? { ...b, hidden: !b.hidden } : b)))}
      />
      <IconButton
        label="Duplicate block"
        icon={Copy}
        disabled={full}
        onClick={() => setBlocks((blocks) => blocks.flatMap((b) => (b.id === block.id ? [b, { ...b, id: newId() }] : [b])))}
      />
      <IconButton label="Delete block" icon={Trash2} danger onClick={() => setBlocks((blocks) => blocks.filter((b) => b.id !== block.id))} />
    </div>
  )
}

/** A block's fields over the whole screen, on phones. */
function BlockSheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
      }}
      className="app-drawer w-full max-w-none border-0 bg-surface p-0 text-ink outline-none"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <h2 id={titleId} className="text-title font-semibold tracking-title">
            {title}
          </h2>
          <Button size="sm" variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
      </div>
    </dialog>
  )
}
