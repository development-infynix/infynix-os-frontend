import { useQuery } from '@tanstack/react-query'
import { BuildingComplexPlus, Check, ChevronDown, FileSpreadsheet, Filter, Pencil, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/Button'
import { CLIENT_IMPORTS, type ImportSubject } from '@/lib/imports'

/*
 * The directory page controls shared by Clients and Companies: the tab
 * switch, the Add menu (Form / Imports) and the filter by import.
 */

/** Filters the client list by the import that created each row. */
export function ImportFilterMenu({
  value,
  onChange,
  subject = CLIENT_IMPORTS,
}: {
  value: string | null
  onChange: (value: string | null) => void
  /** Clients (default) or companies. */
  subject?: ImportSubject
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { data: imports = [] } = useQuery({ ...subject.importsQuery(), enabled: open })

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

  const active = imports.find((item) => item.id === value)

  return (
    <div ref={ref} className="relative">
      <Button
        variant="secondary"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Filter ${subject.many} by import`}
        title={active ? `Import: ${active.name}` : 'Filter by import'}
        className="w-9 px-0!"
      >
        <Filter size={16} strokeWidth={2} aria-hidden />
      </Button>
      {open && (
        <ul
          role="listbox"
          aria-label={`Filter ${subject.many} by import`}
          className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-lg bg-surface py-1 shadow-dialog"
        >
          <li role="presentation">
            <button
              type="button"
              role="option"
              aria-selected={!value}
              onClick={() => {
                onChange(null)
                setOpen(false)
              }}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-body ${
                value
                  ? 'text-ink-2 hover:bg-surface-hover hover:text-ink'
                  : 'bg-secondary-soft font-medium text-secondary-text'
              }`}
            >
              <span className="flex-1">All {subject.many}</span>
              {!value && <Check size={14} strokeWidth={2} aria-hidden />}
            </button>
          </li>
          {imports.length > 0 && (
            <li role="presentation" className="mt-1 border-t border-line pt-1">
              <p className="px-3 pb-1 text-caption text-ink-3">Imports</p>
              <ul>
                {imports.map((item) => (
                  <li key={item.id} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={value === item.id}
                      onClick={() => {
                        onChange(item.id)
                        setOpen(false)
                      }}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-body ${
                        value === item.id
                          ? 'bg-secondary-soft font-medium text-secondary-text'
                          : 'text-ink-2 hover:bg-surface-hover hover:text-ink'
                      }`}
                    >
                      <span className="flex-1 truncate">{item.name}</span>
                      {value === item.id && <Check size={14} strokeWidth={2} aria-hidden />}
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

interface TabButtonProps {
  id: string
  controls: string
  selected: boolean
  onSelect: () => void
  children: ReactNode
}

/** One stop in the recessed control that switches between the two views. */
export function TabButton({ id, controls, selected, onSelect, children }: TabButtonProps) {
  return (
    <button
      type="button"
      id={id}
      role="tab"
      aria-selected={selected}
      aria-controls={controls}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      className={`flex h-8 min-w-[6rem] items-center justify-center rounded-lg px-3 text-label transition-colors ${
        selected ? 'btn btn-primary' : 'font-medium text-ink-2 hover:bg-surface-hover hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

/** Add client entry points: the form now, spreadsheet import later. */
/**
 * Add client: a menu of Form and Imports when the role has both; with only one,
 * the button opens it directly; with neither (no Add or Import clients) it's hidden.
 */
export function AddClientMenu({
  onForm,
  onImport,
  noun = 'client',
}: {
  onForm?: () => void
  onImport?: () => void
  /** "client" or "company": the button reads "Add client" / "Add company". */
  noun?: string
}) {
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

  const both = Boolean(onForm && onImport)
  if (!onForm && !onImport) return null

  return (
    <div ref={ref} className="relative">
      <Button
        variant="primary"
        onClick={() => (both ? setOpen((current) => !current) : (onForm ?? onImport)?.())}
        aria-haspopup={both ? 'menu' : 'dialog'}
        aria-expanded={both ? open : undefined}
        aria-label={`Add ${noun}`}
        title={`Add ${noun}`}
        className="w-9 px-0! sm:w-auto sm:px-3.5!"
      >
        {noun === 'company' ? (
          <BuildingComplexPlus size={16} strokeWidth={2} className="shrink-0" aria-hidden />
        ) : (
          <UserPlus size={16} strokeWidth={2} className="shrink-0" aria-hidden />
        )}
        <span className="hidden sm:inline">Add {noun}</span>
        {both && <ChevronDown size={14} strokeWidth={2} className="hidden shrink-0 sm:inline" aria-hidden />}
      </Button>
      {open && both && (
        <div
          role="menu"
          aria-label={`Add ${noun} options`}
          className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-lg bg-surface py-1 shadow-dialog"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onForm?.()
            }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-body text-ink-2 hover:bg-surface-hover hover:text-ink"
          >
            <Pencil size={15} strokeWidth={1.9} aria-hidden />
            Form
          </button>
          <div className="my-1 border-t border-line" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onImport?.()
            }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-body text-ink-2 hover:bg-surface-hover hover:text-ink"
          >
            <FileSpreadsheet size={15} strokeWidth={1.9} aria-hidden />
            Imports
          </button>
        </div>
      )}
    </div>
  )
}
