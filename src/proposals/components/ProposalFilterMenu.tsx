import { Check, ChevronDown, Filter } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import type { ProposalKind, ProposalListStatus } from '@/lib/proposals'
import { PROPOSAL_STATUS } from './StatusChip'

const STATUS_OPTIONS = (Object.keys(PROPOSAL_STATUS) as ProposalListStatus[]).map((value) => ({
  value,
  label: PROPOSAL_STATUS[value].label,
}))
const KIND_OPTIONS: { value: ProposalKind; label: string }[] = [
  { value: 'quote', label: 'Quotes' },
  { value: 'proposal', label: 'Proposals' },
]

/** '' shows everything. */
export interface ProposalFilters {
  status: ProposalListStatus | ''
  kind: ProposalKind | ''
}

/**
 * The list's one filter button, styled like the Reports filters. Its panel has
 * two headers, Status and Documents; each opens in place to show its choices,
 * one at a time. A dot on the button shows a filter is on.
 */
export function ProposalFilterMenu({ value, onChange }: { value: ProposalFilters; onChange: (value: ProposalFilters) => void }) {
  const [open, setOpen] = useState(false)
  const [section, setSection] = useState<'status' | 'kind' | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const count = (value.status ? 1 : 0) + (value.kind ? 1 : 0)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = (next: 'status' | 'kind') => setSection((current) => (current === next ? null : next))

  return (
    <div ref={ref} className="relative">
      <Button
        variant="secondary"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={count ? `Filter (${count} on)` : 'Filter'}
        title="Filter"
        className="relative w-9 px-0! sm:w-auto sm:px-3!"
      >
        <Filter size={16} strokeWidth={2} className="shrink-0" aria-hidden />
        <span className="hidden sm:inline">Filter</span>
        <ChevronDown size={14} strokeWidth={2} className="hidden shrink-0 text-ink-3 sm:block" aria-hidden />
        {count > 0 && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-secondary ring-2 ring-canvas" />}
      </Button>
      {open && (
        <div
          role="dialog"
          aria-label="Filter quotes and proposals"
          className="absolute right-0 z-30 mt-1 max-h-[calc(100dvh-9rem)] w-64 overflow-y-auto rounded-lg bg-surface shadow-dialog"
        >
          <Section
            title="Status"
            allLabel="All statuses"
            options={STATUS_OPTIONS}
            value={value.status}
            open={section === 'status'}
            onToggle={() => toggle('status')}
            onPick={(status) => onChange({ ...value, status })}
          />
          <Section
            title="Documents"
            allLabel="All documents"
            options={KIND_OPTIONS}
            value={value.kind}
            open={section === 'kind'}
            onToggle={() => toggle('kind')}
            onPick={(kind) => onChange({ ...value, kind })}
          />
          <div className="flex justify-end p-2.5">
            <Button size="sm" variant="secondary" disabled={!count} onClick={() => onChange({ status: '', kind: '' })}>
              Clear filters
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Section<T extends string>({
  title,
  allLabel,
  options,
  value,
  open,
  onToggle,
  onPick,
}: {
  title: string
  allLabel: string
  options: { value: T; label: string }[]
  value: T | ''
  open: boolean
  onToggle: () => void
  onPick: (value: T | '') => void
}) {
  const id = useId()
  const active = options.find((option) => option.value === value)
  const rows: { value: T | ''; label: string }[] = [{ value: '', label: allLabel }, ...options]
  return (
    <div className="border-b border-line">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={id}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-body hover:bg-surface-hover"
      >
        <span className="flex-1 font-semibold text-ink">{title}</span>
        <span className={`truncate text-label ${active ? 'font-medium text-secondary-text' : 'text-ink-3'}`}>{active?.label ?? 'All'}</span>
        <ChevronDown size={14} strokeWidth={2} aria-hidden className={`shrink-0 text-ink-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <ul id={id} hidden={!open} aria-label={title} className="pb-1.5">
        {rows.map((row) => {
          const selected = row.value === value
          return (
            <li key={row.value}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onPick(row.value)}
                className={`flex w-full items-center gap-2 py-2 pr-3 pl-6 text-left text-body ${
                  selected ? 'bg-secondary-soft font-medium text-secondary-text' : 'text-ink-2 hover:bg-surface-hover hover:text-ink'
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{row.label}</span>
                {selected && <Check size={14} strokeWidth={2} aria-hidden className="shrink-0" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
