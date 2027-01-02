import { Check } from 'lucide-react'
import { FormField } from '@/components/FormField'
import { Switch } from '@/components/Switch'
import type { Proposal, ProposalDesign, ProposalDraft } from '@/lib/proposals'
import { SignOffFields } from './DetailsFields'
import { ImageField, TextArea } from './fields'
import type { UpdateDraft } from './useProposalDraft'

const ACCENTS: [string, string][] = [
  ['#017c5f', 'Green'],
  ['#1f4e9e', 'Blue'],
  ['#7a2e5d', 'Plum'],
  ['#b3441e', 'Rust'],
  ['#8a6400', 'Ochre'],
  ['#2b2b2b', 'Charcoal'],
]

/** Design: the accent colour, the cover, and the signature and seal. */
export function DesignPanel({
  draft,
  update,
  proposal,
  files,
  onUploaded,
}: {
  draft: ProposalDraft
  update: UpdateDraft
  proposal: Proposal
  files: Record<string, string>
  onUploaded: (image: { key: string; url: string }) => void
}) {
  const { design } = draft
  const set = (patch: Partial<ProposalDesign>, tag?: string) => update((d) => ({ ...d, design: { ...d.design, ...patch } }), tag)
  return (
    <div className="flex flex-col gap-5">
      <FormField label="Accent colour">
        <div className="flex flex-wrap items-center gap-2">
          {ACCENTS.map(([hex, name]) => {
            const on = design.accent.toLowerCase() === hex
            return (
              <button
                key={hex}
                type="button"
                aria-label={name}
                aria-pressed={on}
                onClick={() => set({ accent: hex })}
                style={{ background: hex }}
                className="grid size-9 place-items-center rounded-lg text-(--paper) shadow-lift"
              >
                {on && <Check size={17} strokeWidth={2.6} aria-hidden />}
              </button>
            )
          })}
          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-label font-medium text-ink-2 hover:bg-surface-hover">
            <input
              type="color"
              value={design.accent}
              onChange={(event) => set({ accent: event.target.value }, 'accent')}
              className="size-6 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            Your own
          </label>
        </div>
      </FormField>
      <div className="flex items-center justify-between gap-3">
        <span className="text-label font-medium text-ink-2">Cover page</span>
        <Switch checked={design.cover} label="Cover page" onChange={(cover) => set({ cover })} />
      </div>
      {design.cover && (
        <>
          <FormField label="Line under the title" htmlFor="design-tagline">
            <TextArea id="design-tagline" rows={2} max={300} value={design.tagline} onChange={(tagline) => set({ tagline }, 'tagline')} />
          </FormField>
          <FormField label="Cover image">
            <ImageField
              label="Cover image"
              url={design.coverKey ? files[design.coverKey] : undefined}
              hasImage={!!design.coverKey}
              onUploaded={(image) => {
                onUploaded(image)
                set({ coverKey: image.key })
              }}
              onRemove={() => set({ coverKey: null })}
            />
          </FormField>
        </>
      )}
      <div>
        <SignOffFields draft={draft} update={update} proposal={proposal} />
        {(proposal.seals.length > 0 || proposal.signatures.length > 0) && (
          <p className="mt-1.5 text-caption text-ink-3">They print in the Closing block.</p>
        )}
      </div>
      <p className="text-caption text-ink-3">The logo, address and GSTIN come from System › Organisation.</p>
    </div>
  )
}
