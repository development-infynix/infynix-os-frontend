import { Plus, Trash2 } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Button } from '@/components/Button'
import { FormField } from '@/components/FormField'
import { Select } from '@/components/Select'
import { Switch } from '@/components/Switch'
import type { ProposalBlock } from '@/lib/proposals'
import { BLOCKS, type BlockField } from '../blocks'
import { ImageField, NumberField, TextArea } from './fields'
import { IconButton } from './IconButton'

interface BlockFormProps {
  block: ProposalBlock
  /** The groups named on items in Pricing. */
  groups: string[]
  files: Record<string, string>
  onChange: (patch: Record<string, unknown>) => void
  onUploaded: (image: { key: string; url: string }) => void
}

/** A block's fields, drawn from its entry in BLOCKS. */
export function BlockForm(props: BlockFormProps) {
  const id = useId()
  return (
    <div className="flex flex-col gap-3.5">
      {BLOCKS[props.block.type].fields.map((field) => (
        <Field key={field.key} id={`${id}-${field.key}`} field={field} {...props} />
      ))}
    </div>
  )
}

function Field({ id, field, block, groups, files, onChange, onUploaded }: BlockFormProps & { id: string; field: BlockField }) {
  const value = (block.data as unknown as Record<string, unknown>)[field.key]
  const set = (next: unknown) => onChange({ [field.key]: next })
  const wrap = (control: ReactNode, hint?: string, group = false) => (
    <FormField label={field.label} htmlFor={group ? undefined : id} hint={hint}>
      {control}
    </FormField>
  )
  switch (field.type) {
    case 'text':
      return wrap(
        <input id={id} maxLength={field.max} placeholder={field.placeholder} value={value as string} onChange={(event) => set(event.target.value)} className="field-input" />,
      )
    case 'area':
      return wrap(<TextArea id={id} max={field.max} value={value as string} onChange={set} />, field.hint)
    case 'list':
      return wrap(
        <TextArea
          id={id}
          rows={4}
          value={(value as string[]).join('\n')}
          onChange={(text) => set(text === '' ? [] : text.split('\n').slice(0, field.max).map((line) => line.slice(0, 500)))}
        />,
        field.hint,
      )
    case 'number':
      return wrap(<NumberField id={id} whole min={field.min} max={field.max} value={value as number} onChange={set} />)
    case 'switch':
      return (
        <div className="flex items-center justify-between gap-3">
          <span className="text-label font-medium text-ink-2">{field.label}</span>
          <Switch checked={value as boolean} label={field.label} onChange={set} />
        </div>
      )
    case 'choice':
      return wrap(
        <div role="radiogroup" aria-label={field.label} className="flex w-fit gap-1 rounded-xl bg-canvas p-1.5 shadow-well">
          {field.options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={value === option.value}
              onClick={() => set(option.value)}
              className={`h-8 rounded-lg px-3 text-label ${value === option.value ? 'btn btn-primary' : 'font-medium text-ink-2 hover:bg-surface-hover hover:text-ink'}`}
            >
              {option.label}
            </button>
          ))}
        </div>,
        undefined,
        true,
      )
    case 'group': {
      // A group no item has any more stays listed, so the choice is visible.
      const names = [...new Set([...groups, ...(value ? [value as string] : [])])]
      return wrap(
        <Select id={id} aria-label={field.label} value={value as string} options={[{ value: '', label: 'All items' }, ...names.map((name) => ({ value: name, label: name }))]} onChange={set} />,
        groups.length ? undefined : 'Give items a group in Pricing to total some of them.',
      )
    }
    case 'groups': {
      const chosen = value as string[]
      const names = [...new Set([...groups, ...chosen])]
      return wrap(
        names.length ? (
          <div className="flex flex-col gap-1">
            {names.map((name) => (
              <label key={name} className="flex cursor-pointer items-center gap-2.5 py-1 text-body text-ink">
                <input
                  type="checkbox"
                  checked={chosen.includes(name)}
                  onChange={(event) => set(event.target.checked ? [...chosen, name] : chosen.filter((other) => other !== name))}
                  className="size-4 accent-(--secondary)"
                />
                {name}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-body text-ink">All items</p>
        ),
        names.length ? 'None ticked shows every item.' : 'Give items a group in Pricing to show some of them.',
        true,
      )
    }
    case 'image':
      return wrap(
        <ImageField
          label={field.label}
          url={value ? files[value as string] : undefined}
          hasImage={!!value}
          onUploaded={(image) => {
            onUploaded(image)
            set(image.key)
          }}
          onRemove={() => set(null)}
        />,
        undefined,
        true,
      )
    case 'pairs':
    case 'rows': {
      const [first, second] = field.type === 'pairs' ? (['title', 'desc'] as const) : (['label', 'value'] as const)
      const entries = value as Record<string, string>[]
      const edit = (index: number, patch: Record<string, string>) => set(entries.map((entry, at) => (at === index ? { ...entry, ...patch } : entry)))
      return wrap(
        <div className="flex flex-col gap-2">
          {entries.map((entry, index) => (
            <div key={index} className="flex items-start gap-1 rounded-lg bg-canvas p-2 shadow-well">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <input
                  aria-label={`${field.entry} ${index + 1} ${first === 'title' ? 'title' : 'label'}`}
                  placeholder={first === 'title' ? 'Title' : 'Label'}
                  maxLength={200}
                  value={entry[first]}
                  onChange={(event) => edit(index, { [first]: event.target.value })}
                  className="field-input"
                />
                <TextArea
                  aria-label={`${field.entry} ${index + 1} ${second === 'desc' ? 'text' : 'value'}`}
                  placeholder={second === 'desc' ? 'Text' : 'Value'}
                  rows={1}
                  max={second === 'desc' ? 1000 : 500}
                  value={entry[second]}
                  onChange={(next) => edit(index, { [second]: next })}
                />
              </div>
              <IconButton label={`Delete ${field.entry}`} icon={Trash2} onClick={() => set(entries.filter((_, at) => at !== index))} />
            </div>
          ))}
          <Button size="sm" className="w-fit" disabled={entries.length >= field.max} onClick={() => set([...entries, { [first]: '', [second]: '' }])}>
            <Plus size={15} strokeWidth={2.2} aria-hidden />
            Add {field.entry}
          </Button>
        </div>,
        undefined,
        true,
      )
    }
  }
}
