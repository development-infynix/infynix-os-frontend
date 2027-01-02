import { ChevronDown, Copy, Plus, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/Button'
import { FormField } from '@/components/FormField'
import { Select } from '@/components/Select'
import { formatMoney } from '@/lib/payments'
import type { ProposalItem } from '@/lib/proposals'
import { groupsOf, newId, newItem } from '../blocks'
import type { DocumentTotals, Recurrence, TaxMode } from '../pricing'
import { NumberField, TextArea } from './fields'
import { IconButton } from './IconButton'
import { SortableList } from './SortableList'
import type { UpdateDraft } from './useProposalDraft'

const RECURRENCE_OPTIONS: { value: Recurrence; label: string }[] = [
  { value: 'one_time', label: 'One time' },
  { value: 'monthly', label: 'Every month' },
  { value: 'quarterly', label: 'Every quarter' },
  { value: 'yearly', label: 'Every year' },
]
const TAX_LABEL: Record<TaxMode, string> = { none: '', cgst_sgst: 'CGST + SGST', igst: 'IGST' }
const MAX_ITEMS = 200

/** The line items of a quote or proposal: one card each, the open one showing its fields, with the totals below. */
export function ItemsEditor({
  items,
  totals,
  taxMode,
  grouped = false,
  update,
}: {
  items: ProposalItem[]
  totals: DocumentTotals
  taxMode: TaxMode
  /** Proposals: items can be put in groups that price blocks pick from. */
  grouped?: boolean
  update: UpdateDraft
}) {
  const [open, setOpen] = useState<string | null>(items.length === 1 ? items[0].id : null)
  const listId = useId()
  const setItems = (change: (items: ProposalItem[]) => ProposalItem[], tag?: string) =>
    update((draft) => ({ ...draft, items: change(draft.items) }), tag)
  const edit = (id: string, patch: Partial<ProposalItem>) =>
    setItems((all) => all.map((item) => (item.id === id ? { ...item, ...patch } : item)), `item-${id}-${Object.keys(patch).join()}`)

  function add() {
    // A new item starts with the last one's GST rate: most documents use one.
    const item = newItem(items.at(-1)?.taxPct ?? (taxMode === 'none' ? 0 : 18))
    setItems((all) => [...all, item])
    setOpen(item.id)
  }

  return (
    <div>
      {items.length === 0 && <p className="mb-3 text-label text-ink-3">No items yet. Add what you’re charging for.</p>}
      <SortableList
        items={items}
        nameOf={(item) => item.name || 'item'}
        onReorder={(next) => setItems(() => next)}
        className="flex flex-col gap-2"
      >
        {(item, grip, index) => {
          const isOpen = open === item.id
          const id = `${listId}-${item.id}`
          return (
            <div className="rounded-xl bg-surface shadow-lift">
              <div className="flex items-center gap-1 p-1.5">
                {grip}
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : item.id)}
                  aria-expanded={isOpen}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-surface-hover"
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate font-medium ${item.name ? 'text-ink' : 'text-ink-3'}`}>{item.name || 'New item'}</span>
                    <span className="block truncate text-caption text-ink-3 tabular-nums">
                      {item.qty} × {formatMoney(item.unitPrice)}
                      {item.discountPct ? ` · ${item.discountPct}% off` : ''}
                      {grouped && item.group ? ` · ${item.group}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-label font-semibold text-ink tabular-nums">{formatMoney(totals.lines[index]?.taxable ?? 0)}</span>
                  <ChevronDown size={16} strokeWidth={2} aria-hidden className={`shrink-0 text-ink-3 transition-transform duration-press ${isOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>
              {isOpen && (
                <div className="flex flex-col gap-3 border-t border-line p-3.5">
                  <FormField label="Item" htmlFor={`${id}-name`}>
                    <input
                      id={`${id}-name`}
                      autoFocus={!item.name}
                      maxLength={200}
                      value={item.name}
                      onChange={(event) => edit(item.id, { name: event.target.value })}
                      className="field-input"
                    />
                  </FormField>
                  <FormField label="Description" htmlFor={`${id}-description`}>
                    <TextArea id={`${id}-description`} rows={2} max={2000} value={item.description} onChange={(description) => edit(item.id, { description })} />
                  </FormField>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField label="Quantity" htmlFor={`${id}-qty`}>
                      <NumberField id={`${id}-qty`} max={99999.99} value={item.qty} onChange={(qty) => edit(item.id, { qty })} />
                    </FormField>
                    <FormField label="Rate (₹)" htmlFor={`${id}-rate`}>
                      <NumberField id={`${id}-rate`} max={99999999.99} value={item.unitPrice} onChange={(unitPrice) => edit(item.id, { unitPrice })} />
                    </FormField>
                    <FormField label="Discount" htmlFor={`${id}-discount`}>
                      <NumberField id={`${id}-discount`} max={100} suffix="%" value={item.discountPct} onChange={(discountPct) => edit(item.id, { discountPct })} />
                    </FormField>
                    <FormField label="GST" htmlFor={`${id}-tax`}>
                      <NumberField id={`${id}-tax`} max={100} suffix="%" value={item.taxPct} onChange={(taxPct) => edit(item.id, { taxPct })} />
                    </FormField>
                  </div>
                  <div className={grouped ? 'grid grid-cols-2 gap-3' : ''}>
                    <FormField label="Charged" htmlFor={`${id}-recurrence`}>
                      <Select
                        id={`${id}-recurrence`}
                        aria-label="Charged"
                        value={item.recurrence}
                        options={RECURRENCE_OPTIONS}
                        onChange={(recurrence) => edit(item.id, { recurrence })}
                      />
                    </FormField>
                    {grouped && (
                      <FormField label="Group" htmlFor={`${id}-group`}>
                        <input
                          id={`${id}-group`}
                          list={`${listId}-groups`}
                          maxLength={100}
                          placeholder="None"
                          value={item.group}
                          onChange={(event) => edit(item.id, { group: event.target.value })}
                          className="field-input"
                        />
                      </FormField>
                    )}
                  </div>
                  <div className="flex justify-end gap-1">
                    <IconButton
                      label="Duplicate item"
                      icon={Copy}
                      disabled={items.length >= MAX_ITEMS}
                      onClick={() => setItems((all) => all.flatMap((other) => (other.id === item.id ? [other, { ...other, id: newId() }] : [other])))}
                    />
                    <IconButton label="Delete item" icon={Trash2} danger onClick={() => setItems((all) => all.filter((other) => other.id !== item.id))} />
                  </div>
                </div>
              )}
            </div>
          )
        }}
      </SortableList>
      {grouped && (
        <datalist id={`${listId}-groups`}>
          {groupsOf(items).map((group) => (
            <option key={group} value={group} />
          ))}
        </datalist>
      )}
      <Button size="sm" className="mt-3" onClick={add} disabled={items.length >= MAX_ITEMS}>
        <Plus size={15} strokeWidth={2.2} aria-hidden />
        Add item
      </Button>

      {items.length > 0 && (
        <dl className="mt-4 rounded-xl bg-surface px-3.5 py-2.5 text-label tabular-nums shadow-lift [&>div]:flex [&>div]:justify-between [&>div]:py-1">
          {Number(totals.discount) > 0 && (
            <div>
              <dt className="text-ink-2">Discount</dt>
              <dd>− {formatMoney(totals.discount)}</dd>
            </div>
          )}
          <div>
            <dt className="text-ink-2">Subtotal</dt>
            <dd>{formatMoney(totals.taxable)}</dd>
          </div>
          {taxMode === 'none' ? (
            <div>
              <dt className="text-ink-3">No GST: your organisation has no GSTIN</dt>
            </div>
          ) : (
            <div>
              <dt className="text-ink-2">{TAX_LABEL[taxMode]}</dt>
              <dd>{formatMoney(totals.tax)}</dd>
            </div>
          )}
          {totals.recurring.length > 0 && (
            <>
              {Number(totals.oneOff) > 0 && (
                <div>
                  <dt className="text-ink-2">One time</dt>
                  <dd>{formatMoney(totals.oneOff)}</dd>
                </div>
              )}
              {totals.recurring.map(({ recurrence, total }) => (
                <div key={recurrence}>
                  <dt className="text-ink-2">{RECURRENCE_OPTIONS.find((option) => option.value === recurrence)?.label}</dt>
                  <dd>{formatMoney(total)}</dd>
                </div>
              ))}
            </>
          )}
          <div className="font-semibold text-ink">
            <dt>{totals.recurring.length ? 'Total, first period' : 'Total'}</dt>
            <dd>{formatMoney(totals.total)}</dd>
          </div>
        </dl>
      )}
    </div>
  )
}
