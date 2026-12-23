import { Check, ChevronDown, Loader2, Search } from 'lucide-react'
import { useId, type ReactNode } from 'react'

export interface PickerOption {
  value: string
  label: ReactNode
  meta?: ReactNode
  /** A destructive choice: red text in the list. */
  danger?: boolean
}

/**
 * A picker that expands in place, pushing the form down, instead of floating
 * over it: the field-style header shows the choice, and the list (with an
 * optional search at its top) opens underneath. Height animates through grid
 * rows (0fr → 1fr), as in the pipeline drawer; a closed list stays out of the
 * tab order.
 */
export function ExpandPicker({
  label,
  open,
  onToggle,
  disabled,
  loading,
  placeholder,
  value,
  selected,
  options,
  onPick,
  emptyText,
  search,
}: {
  label: string
  open: boolean
  onToggle: () => void
  disabled: boolean
  loading: boolean
  placeholder: string
  value: ReactNode | null
  selected: string
  options: PickerOption[]
  onPick: (value: string) => void
  emptyText: string
  search?: { query: string; onQuery: (query: string) => void; placeholder: string; fetching: boolean }
}) {
  const listId = useId()
  const shown = open && !disabled
  return (
    <div
      className={`overflow-hidden rounded-md bg-surface shadow-[inset_0_0_0_1px_var(--line-strong)] ${
        disabled ? 'opacity-60' : ''
      }`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && shown) {
          e.stopPropagation()
          onToggle()
        }
      }}
    >
      <button
        type="button"
        disabled={disabled}
        aria-expanded={shown}
        aria-controls={listId}
        aria-label={`${label}: ${typeof value === 'string' ? value : value ? 'chosen' : placeholder}`}
        onClick={onToggle}
        className="flex h-10 w-full items-center gap-2 px-3 text-left disabled:cursor-not-allowed"
      >
        <span className={`min-w-0 flex-1 truncate text-body ${value ? 'text-ink' : 'text-ink-3'}`}>
          {value ?? placeholder}
        </span>
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden
          className={`shrink-0 text-ink-3 transition-transform duration-enter ${shown ? 'rotate-180' : ''}`}
        />
      </button>
      <div
        id={listId}
        className={`grid transition-[grid-template-rows] duration-enter ease-out-expo ${
          shown ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
        inert={!shown}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-line">
            {search && (
              <div className="relative border-b border-line p-1.5">
                <Search
                  size={15}
                  strokeWidth={2}
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3"
                />
                <input
                  aria-label={search.placeholder}
                  value={search.query}
                  onChange={(e) => search.onQuery(e.target.value)}
                  placeholder={search.placeholder}
                  className="field-input h-9 pl-8"
                />
                {search.fetching && (
                  <Loader2
                    size={15}
                    strokeWidth={2}
                    aria-hidden
                    className="absolute top-1/2 right-4 -translate-y-1/2 animate-spin text-ink-3"
                  />
                )}
              </div>
            )}
            <ul role="listbox" aria-label={label} className="max-h-60 overflow-y-auto py-1">
              {options.length === 0 ? (
                <li className="px-3 py-2 text-label text-ink-3">{loading ? 'Loading…' : emptyText}</li>
              ) : (
                options.map((option) => {
                  const isSelected = option.value === selected
                  return (
                    <li key={option.value} role="option" aria-selected={isSelected}>
                      <button
                        type="button"
                        onClick={() => onPick(option.value)}
                        className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-body ${
                          isSelected
                            ? 'bg-secondary-soft font-medium text-secondary-text'
                            : option.danger
                              ? 'text-danger hover:bg-danger-soft'
                              : 'text-ink-2 hover:bg-surface-hover hover:text-ink'
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate">{option.label}</span>
                        {option.meta && <span className="shrink-0 text-caption text-ink-3">{option.meta}</span>}
                        <Check
                          size={15}
                          strokeWidth={2.2}
                          aria-hidden
                          className={`shrink-0 ${isSelected ? '' : 'invisible'}`}
                        />
                      </button>
                    </li>
                  )
                })
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
