import { useQuery } from '@tanstack/react-query'
import { FileText, Search, X } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/Button'
import { Loader } from '@/components/Loader'
import { Modal } from '@/components/Modal'
import { SearchIllustration } from '@/components/SearchIllustration'
import { formatMoney } from '@/lib/payments'
import { KIND_LABEL, proposalsQuery, type ProposalSummary } from '@/lib/proposals'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { StatusChip } from './StatusChip'

interface SearchProposalsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the chosen document; the page opens it. */
  onSelect: (item: ProposalSummary) => void
}

/**
 * Find a quote or proposal by number, title or customer (same dialog as Search
 * clients). ↑/↓ move through results; Enter or a click opens it.
 */
export function SearchProposalsDialog({ open, onOpenChange, onSelect }: SearchProposalsDialogProps) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Search quotes and proposals">
      {/* Mounted only while open, so every search starts empty. */}
      {open && (
        <SearchPanel
          onSelect={(item) => {
            onOpenChange(false)
            onSelect(item)
          }}
        />
      )}
    </Modal>
  )
}

function SearchPanel({ onSelect }: { onSelect: (item: ProposalSummary) => void }) {
  const [text, setText] = useState('')
  const query = useDebouncedValue(text.trim(), 300)
  const { data, isFetching, isError, refetch } = useQuery({
    ...proposalsQuery({ q: query }, 1),
    enabled: !!query,
  })
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const typing = text.trim() !== query

  const [highlight, setHighlight] = useState<{ items: ProposalSummary[] | undefined; index: number }>({
    items: undefined,
    index: 0,
  })
  const active = highlight.items === data?.items ? highlight.index : 0
  const setActive = (next: number | ((i: number) => number)) =>
    setHighlight({ items: data?.items, index: typeof next === 'function' ? next(active) : next })

  const items = query ? (data?.items ?? []) : []
  const pending = query.length > 0 && (typing || (isFetching && !data))

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!items.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => (index + 1) % items.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => (index - 1 + items.length) % items.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      onSelect(items[active])
    }
  }

  return (
    <div className="px-5 pt-4 pb-5">
      <div className="relative">
        <Search
          size={16}
          strokeWidth={2}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3"
        />
        <input
          ref={inputRef}
          autoFocus
          type="search"
          role="combobox"
          aria-expanded={items.length > 0}
          aria-controls={listId}
          aria-activedescendant={items.length ? `${listId}-${active}` : undefined}
          aria-autocomplete="list"
          aria-label="Search by number, title or customer"
          placeholder="Number, title or customer"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          className="field-input pr-10 pl-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {text && (
          <button
            type="button"
            onClick={() => {
              setText('')
              inputRef.current?.focus()
            }}
            aria-label="Clear search"
            className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-ink-3 hover:text-ink"
          >
            <X size={15} strokeWidth={2} />
          </button>
        )}
      </div>

      <div className="mt-3 h-72 overflow-y-auto overscroll-contain" aria-live="polite">
        {!query ? (
          <div className="grid h-full place-items-center text-center">
            <div>
              <SearchIllustration subject="document" />
              <p className="mt-2 text-label text-ink-3">Search by number, title or customer</p>
            </div>
          </div>
        ) : isError ? (
          <div className="grid h-full place-items-center text-center">
            <div>
              <p className="text-body text-ink-2">Search isn’t working right now.</p>
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          </div>
        ) : pending ? (
          <div className="grid h-full place-items-center">
            <Loader label="Searching quotes and proposals" />
          </div>
        ) : !items.length ? (
          <div className="grid h-full place-items-center text-center">
            <div>
              <SearchIllustration subject="document" missing />
              <p className="mt-2 text-label text-ink-3">No quotes or proposals match “{query}”.</p>
            </div>
          </div>
        ) : (
          <ul
            id={listId}
            role="listbox"
            aria-label="Matching quotes and proposals"
            className="flex flex-col gap-0.5"
          >
            {items.map((item, index) => (
              <li
                key={item.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => onSelect(item)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 ${
                  index === active ? 'bg-surface-hover' : ''
                }`}
              >
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary-soft text-secondary-text"
                >
                  <FileText size={16} strokeWidth={1.9} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{item.title}</span>
                  <span className="block truncate text-caption text-ink-3 tabular-nums">
                    {item.code} · {KIND_LABEL[item.kind]} · {item.buyerName}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="text-label font-semibold text-ink tabular-nums">{formatMoney(item.valueTotal)}</span>
                  <StatusChip status={item.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {items.length > 0 && <p className="mt-2 text-caption text-ink-3">↑ ↓ to move · Enter to open</p>}
    </div>
  )
}
