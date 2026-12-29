import { Check, Filter } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import type { RuleListFilter } from '@/lib/payments'

const GROUPS: { label: string | null; options: { value: RuleListFilter; label: string }[] }[] = [
  { label: null, options: [{ value: 'all', label: 'All rules' }] },
  {
    label: 'Status',
    options: [
      { value: 'active', label: 'In use' },
      { value: 'archived', label: 'Ended' },
    ],
  },
  {
    label: 'Type',
    options: [
      { value: 'recurring', label: 'Recurring' },
      { value: 'one_time', label: 'One-time' },
    ],
  },
]

/**
 * Payments › Rules filter, an icon button like Clients' import filter: all
 * rules, in use or ended, recurring or one-time (filtered on the server). A
 * dot on the button shows a filter is on.
 */
export function RuleFilterMenu({ value, onChange }: { value: RuleListFilter; onChange: (value: RuleListFilter) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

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

  const current = GROUPS.flatMap((group) => group.options).find((option) => option.value === value)

  return (
    <div ref={ref} className="relative">
      <Button
        variant="secondary"
        onClick={() => setOpen((next) => !next)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Filter rules: ${current?.label ?? 'All rules'}`}
        title={value === 'all' ? 'Filter rules' : `Showing: ${current?.label}`}
        className="relative w-9 px-0!"
      >
        <Filter size={16} strokeWidth={2} aria-hidden />
        {value !== 'all' && <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-secondary" />}
      </Button>
      {open && (
        <ul
          role="listbox"
          aria-label="Filter rules"
          className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-lg bg-surface py-1 shadow-dialog"
        >
          {GROUPS.map((group) => (
            <li
              key={group.label ?? 'all'}
              role="presentation"
              className={group.label ? 'mt-1 border-t border-line pt-1' : undefined}
            >
              {group.label && <p className="px-3 pb-1 text-caption text-ink-3">{group.label}</p>}
              <ul>
                {group.options.map((option) => {
                  const selected = option.value === value
                  return (
                    <li key={option.value} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onChange(option.value)
                          setOpen(false)
                        }}
                        className={`flex w-full items-center gap-2 px-3 py-2 text-left text-body ${
                          selected
                            ? 'bg-secondary-soft font-medium text-secondary-text'
                            : 'text-ink-2 hover:bg-surface-hover hover:text-ink'
                        }`}
                      >
                        <span className="flex-1">{option.label}</span>
                        {selected && <Check size={14} strokeWidth={2} aria-hidden />}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
