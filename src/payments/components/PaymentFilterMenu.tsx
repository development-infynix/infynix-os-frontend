import { useQuery } from '@tanstack/react-query'
import { Filter } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/Button'
import { ExpandPicker } from '@/components/ExpandPicker'
import {
  METHOD_LABEL,
  PAYMENT_METHODS,
  paymentPipelinesQuery,
  paymentRecordersQuery,
  type LedgerFilters,
  type PaymentMethod,
} from '@/lib/payments'
import { useDebouncedValue } from '@/lib/use-debounced-value'

type Section = 'pipeline' | 'recorder' | 'method'

const ALL = ''

/**
 * The ledger's filter, an icon button like Clients' import filter. Its panel
 * holds three pickers that expand in place, one at a time, so no list ever
 * floats over another: Pipeline and Recorded by search on the server and
 * scroll inside; Method is a short list. A dot on the button shows a filter
 * is on.
 */
export function PaymentFilterMenu({
  value,
  onChange,
}: {
  value: LedgerFilters
  onChange: (value: LedgerFilters) => void
}) {
  const [open, setOpen] = useState(false)
  const [section, setSection] = useState<Section | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const [pipelineText, setPipelineText] = useState('')
  const [recorderText, setRecorderText] = useState('')
  const pipelineQ = useDebouncedValue(pipelineText.trim())
  const recorderQ = useDebouncedValue(recorderText.trim())
  const pipelines = useQuery({ ...paymentPipelinesQuery(pipelineQ), enabled: open && section === 'pipeline' })
  const recorders = useQuery({ ...paymentRecordersQuery(recorderQ), enabled: open && section === 'recorder' })
  // Names of what's picked, so the header still shows them when a search hides the row.
  const [names, setNames] = useState<Record<string, string>>({})
  const count = (['pipelineId', 'recordedBy', 'method'] as const).filter((key) => value[key]).length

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

  const toggle = (next: Section) => setSection((current) => (current === next ? null : next))
  const pick = <K extends 'pipelineId' | 'recordedBy' | 'method'>(key: K, picked: string, label?: string) => {
    if (picked && label) setNames((current) => ({ ...current, [picked]: label }))
    onChange({ ...value, [key]: picked || undefined })
    setSection(null)
  }

  const pipelineOptions = [
    { value: ALL, label: 'All pipelines' },
    ...(pipelines.data ?? []).map((pipeline) => ({ value: pipeline.id, label: pipeline.name })),
  ]
  const recorderOptions = [
    { value: ALL, label: 'Anyone' },
    ...(recorders.data ?? []).map((person) => ({ value: person.id, label: person.fullName })),
  ]
  const methodOptions = [
    { value: ALL, label: 'Any method' },
    ...PAYMENT_METHODS.map((method) => ({ value: method, label: METHOD_LABEL[method] })),
  ]

  return (
    <div ref={ref} className="relative">
      <Button
        variant="secondary"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={count ? `Filter payments (${count} on)` : 'Filter payments'}
        title="Filter payments"
        className="relative w-9 px-0!"
      >
        <Filter size={16} strokeWidth={2} aria-hidden />
        {count > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-secondary" />}
      </Button>
      {open && (
        <div
          role="dialog"
          aria-label="Filter payments"
          className="absolute right-0 z-20 mt-1 flex max-h-[min(34rem,calc(100dvh-8rem))] w-72 flex-col gap-2.5 overflow-y-auto rounded-lg bg-surface p-3 shadow-dialog"
        >
          <FilterField label="Pipeline">
            <ExpandPicker
              label="Pipeline"
              open={section === 'pipeline'}
              onToggle={() => toggle('pipeline')}
              disabled={false}
              loading={pipelines.isPending}
              placeholder="All pipelines"
              value={value.pipelineId ? (names[value.pipelineId] ?? 'Selected pipeline') : null}
              selected={value.pipelineId ?? ALL}
              options={pipelineOptions}
              onPick={(picked) =>
                pick('pipelineId', picked, pipelines.data?.find((pipeline) => pipeline.id === picked)?.name)
              }
              emptyText="No pipelines match."
              search={{
                query: pipelineText,
                onQuery: setPipelineText,
                placeholder: 'Search pipelines',
                fetching: pipelines.isFetching,
              }}
            />
          </FilterField>
          <FilterField label="Recorded by">
            <ExpandPicker
              label="Recorded by"
              open={section === 'recorder'}
              onToggle={() => toggle('recorder')}
              disabled={false}
              loading={recorders.isPending}
              placeholder="Anyone"
              value={value.recordedBy ? (names[value.recordedBy] ?? 'Selected person') : null}
              selected={value.recordedBy ?? ALL}
              options={recorderOptions}
              onPick={(picked) =>
                pick('recordedBy', picked, recorders.data?.find((person) => person.id === picked)?.fullName)
              }
              emptyText="No one matches."
              search={{
                query: recorderText,
                onQuery: setRecorderText,
                placeholder: 'Search people',
                fetching: recorders.isFetching,
              }}
            />
          </FilterField>
          <FilterField label="Method">
            <ExpandPicker
              label="Method"
              open={section === 'method'}
              onToggle={() => toggle('method')}
              disabled={false}
              loading={false}
              placeholder="Any method"
              value={value.method ? METHOD_LABEL[value.method] : null}
              selected={value.method ?? ALL}
              options={methodOptions}
              onPick={(picked) => pick('method', picked as PaymentMethod | '')}
              emptyText="No methods."
            />
          </FilterField>
          <div className="flex justify-end border-t border-line pt-2.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={!count}
              onClick={() => {
                onChange({ q: value.q, from: value.from, to: value.to })
                setSection(null)
              }}
            >
              Clear filters
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="mb-1 block text-caption font-medium text-ink-3">{label}</span>
      {children}
    </div>
  )
}
